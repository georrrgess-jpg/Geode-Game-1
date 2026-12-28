/**
 * The soundtrack player. Seven composed pieces (music/compose.py, rendered by music/render.py) are
 * fetched from audio/music/ on demand and looped through Web Audio: the title theme, two workshop
 * themes and a quiet interlude that take turns, the Deep Dig, the Gold Fever and the Titan piece. Changes
 * crossfade (the old piece keeps playing until the new one is in), and each theme remembers its
 * place through fever, pauses and the music switch. The eight places (`setPlace`, see score.ts)
 * each order the workshop pieces their own way, colour the room and add a sparse synthesised layer
 * on the recording's chords. A piece that cannot be loaded is stood in for by the synthesised band
 * in score.ts: `schedule` then returns its notes for the caller to play.
 *
 * The caller owns volume, ducking and mute (the node passed to `attach` and what follows it),
 * calls `schedule` on a short timer while music is wanted and `reset` when it is not.
 */
import { LOOP_START, TRACKS, type TrackId } from '../assets/music/tracks';
import { decodeAudio, fetchAudio } from './files';
import { clipOf, onItsWay, type Clip } from './packs';
import { INSTRUMENTS, renderInstrument, zoneFor, type InstrumentName } from './instruments';
import {
  layerNotes, urgentNotes, PLACES, SynthArranger, type Motif, type Note, type Place, type Scene,
} from './score';
import { RENDER_RATE } from './synth';

export type { Note, Scene };

/** Decoding at the files' own rate keeps the buffers a third smaller. */
const DECODE_RATE = 32000;
/** A piece that failed to load is asked for again after this long. */
const RETRY = 30;
const PIECES: Record<TrackId, { file: string; loop: number; meter?: number; chart?: string }> = TRACKS;
/** Level of each place's synthesised layer against the recordings, evened out by ear-weight. */
const LAYER: Record<Motif, number> = {
  drops: 1.1, drone: 0.7, strum: 2.2, glass: 1.6, frost: 0.65, embers: 1.2, court: 1.55, stars: 0.65,
};
/** Level of the drum in the last part of a Titan fight, the same in every place. */
const URGENT = 0.75;
/** Crossfade lengths in seconds. */
const FADE = { resume: 1.2, scene: 2.2, rotate: 5, toFever: 0.8, toTitan: 0.9, fromFever: 2.2, stop: 0.25 };
/** Level at the middle of a fade: two pieces crossing keep the loudness even. */
const HALF = 0.71;

interface Deck {
  id: TrackId;
  src: AudioBufferSourceNode;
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

interface Tail {
  pair: Float32Array<ArrayBuffer>[];
  channel: number;
  at: number;
  low: number;
}
const hallTails = new Map<number, Tail>();
/** Samples between two looks at the clock. */
const HALL_STRIDE = 2048;

/**
 * The hall's echo, computed once a sample rate and a slice at a time: works for `ms` at most and
 * says whether it is whole. The sound system asks for it in quiet moments.
 */
export function growHall(rate: number, ms: number): boolean {
  const length = Math.floor(rate * 2.6);
  let tail = hallTails.get(rate);
  if (!tail) hallTails.set(rate, (tail = { pair: [new Float32Array(length), new Float32Array(length)], channel: 0, at: 0, low: 0 }));
  const began = performance.now();
  while (tail.channel < 2) {
    const d = tail.pair[tail.channel]!;
    const stop = Math.min(length, tail.at + HALL_STRIDE);
    let { low } = tail;
    for (let i = tail.at; i < stop; i++) {
      const t = i / length;
      // The tail darkens as it dies.
      low += (0.45 - 0.3 * t) * (Math.random() * 2 - 1 - low);
      d[i] = low * (1 - t) * (1 - t) * (1 - t) * Math.min(1, i / (rate * 0.03));
    }
    tail.low = low;
    tail.at = stop;
    if (stop >= length) {
      tail.channel++;
      tail.at = 0;
      tail.low = 0;
    }
    if (performance.now() - began >= ms) break;
  }
  return tail.channel >= 2;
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

async function decode(ctx: BaseAudioContext, id: TrackId, urgent: boolean): Promise<AudioBuffer> {
  const data = await fetchAudio(PIECES[id].file);
  let decoder: BaseAudioContext = ctx;
  try {
    decoder = new OfflineAudioContext(2, 1, DECODE_RATE);
  } catch {
    // Some browsers refuse the low rate: the live context decodes instead, at its own.
  }
  const buffer = await decodeAudio(decoder, data, urgent);
  if (buffer.duration < LOOP_START + PIECES[id].loop) throw new Error(`short track ${id}`);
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
  private readonly positions = new Map<TrackId, number>();
  /** Pieces that would not load, and when they last failed (context time). */
  private readonly broken = new Map<TrackId, number>();
  /** The first piece, fetched and decoded before there is a context to play it. */
  private early: { id: TrackId; buffer: Promise<AudioBuffer> } | null = null;
  private room: Room | null = null;
  private hallStands = false;
  private place = 0;
  /** Which entry of the place's order is playing. */
  private step = 0;
  /** Turns taken so far: it varies the layer from one visit to the next. */
  private turn = 0;
  /** Seconds the current turn has been heard before this deck. */
  private heard = 0;
  private readonly samples = new Map<string, AudioBuffer>();
  /** The last part of a Titan fight, and the beat at which its drum came in. */
  private urgent = false;
  private urgentFrom = -1;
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
    this.broken.clear();
    this.samples.clear();
    this.hallStands = false;
    try {
      this.room = buildRoom(ctx, out);
      this.colour(ctx.currentTime, 0.01);
    } catch {
      this.room = null; // plays dry
    }
    this.load(this.wanted());
  }

  /**
   * The echo of the hall, which `attach` leaves out: a slice of the work at a time, then the
   * convolver in a turn of its own. True once it stands. Until then the pieces play a little drier.
   */
  raiseHall(ms: number): boolean {
    const { ctx, room } = this;
    if (!ctx || !room || this.hallStands) return true;
    if (hallTails.get(ctx.sampleRate)?.channel !== 2) {
      growHall(ctx.sampleRate, ms);
      return false;
    }
    this.hallStands = true;
    const { pair } = hallTails.get(ctx.sampleRate)!;
    const ir = ctx.createBuffer(2, pair[0]!.length, ctx.sampleRate);
    pair.forEach((d, c) => ir.getChannelData(c).set(d));
    const convolver = ctx.createConvolver();
    convolver.buffer = ir;
    room.low.connect(convolver);
    convolver.connect(room.hall);
    return true;
  }

  /** The chord that is sounding, as pitch classes: root, third (or fourth), fifth. Null where nobody wrote it down. */
  chordAt(at: number): readonly [root: number, third: number, fifth: number] | null {
    const deck = this.deck;
    const track = deck && PIECES[deck.id];
    if (!deck || !track?.chart) return null;
    const bars = track.chart.split('|');
    const position = (((deck.offset + at - deck.startAt) % track.loop) + track.loop) % track.loop;
    const bar = (position / track.loop) * bars.length;
    const names = bars[Math.min(bars.length - 1, Math.floor(bar))]!.split(' ');
    const name = /^([A-G])([b#]?)(m(?!aj))?(.*)/.exec(names[Math.floor((bar % 1) * names.length)]!);
    if (!name) return null;
    const root = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[name[1]!]! + (name[2] === '#' ? 1 : name[2] === 'b' ? 11 : 0)) % 12;
    return [root, (root + (name[4]!.includes('sus') ? 5 : name[3] ? 3 : 4)) % 12, (root + 7) % 12];
  }

  /**
   * Get the first piece ready before the first gesture, so it starts with the tap that unlocks
   * audio. Decoding on an offline context needs no gesture and makes no sound.
   */
  preload(): void {
    if (this.ctx || typeof OfflineAudioContext !== 'function') return;
    const id = this.wanted();
    if (this.early?.id === id) return;
    try {
      this.early = { id, buffer: decode(new OfflineAudioContext(2, 1, DECODE_RATE), id, true) };
      // Reported (and stood in for) when the player asks for it.
      this.early.buffer.catch(() => {});
    } catch {
      this.early = null;
    }
  }

  /** The place (tier 1 and up) the player is working in: order, room and layer follow it. */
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
    this.scene = scene;
    // A fever pauses with the workshop and is still on afterwards; a new session starts without.
    if (scene === 'title') this.fever = false;
    this.fadeIn = scene === 'titan' ? FADE.toTitan : FADE.scene;
    this.synth.setScene(scene);
    this.setUrgent(false);
    if (scene === 'title') this.positions.delete('title');
    if (scene === 'dig' || scene === 'titan') this.positions.delete(scene);
    // The piece playing now carries on until the new one has arrived (see `schedule`).
    if (this.ctx) this.load(this.wanted());
  }

  /** The drum over the fight piece, for the last part of a Titan fight. */
  setUrgent(on: boolean): void {
    this.urgent = on;
    this.urgentFrom = -1;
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
    if (!this.ctx) return at;
    // Only a playing soundtrack changes over now; a silent one waits for `schedule`.
    const id = this.wanted();
    if (this.deck && this.deck.id !== id && this.buffers.get(id)) {
      this.stop(from, on ? FADE.toFever : FADE.fromFever);
      this.start(id, from);
    }
    return this.broken.has(id) ? at : from;
  }

  get sectionId(): string {
    if (this.fever && this.scene === 'game') return 'fever';
    return this.deck?.id ?? this.synth.sectionId;
  }

  /** Keep the right piece playing. Returns notes only when the synthesised band is standing in. */
  schedule(now: number, until: number): Note[] {
    if (!this.ctx) return this.synth.schedule(now, until);
    const id = this.wanted();
    if (!this.buffers.get(id)) {
      this.load(id);
      if (this.broken.has(id)) {
        if (this.deck) this.stop(now, FADE.stop);
        return this.synth.schedule(now, until);
      }
    } else if (this.deck?.id !== id) {
      this.stop(now, this.fadeIn);
      this.start(id, now + 0.03);
    } else if (this.scene === 'game' && !this.fever) {
      this.load('fever'); // ready before it is needed
      this.takeTurns(now);
    } else if (this.scene === 'title') {
      this.load(this.setting.order[this.step]![0]); // so the workshop follows the title at once
    }
    this.writeLayer(now, until);
    return [];
  }

  private get setting(): Place {
    return PLACES[this.place]!;
  }

  private wanted(): TrackId {
    if (this.scene === 'title') return 'title';
    if (this.scene === 'dig' || this.scene === 'titan') return this.scene;
    return this.fever ? 'fever' : this.setting.order[this.step]![0];
  }

  /** Move on along the place's order once the current turn has had its time. */
  private takeTurns(now: number): void {
    const deck = this.deck!;
    const { order } = this.setting;
    const [id, times] = order[this.step]!;
    const length = times * PIECES[id].loop;
    const played = this.heard + now - deck.since;
    const after = (this.step + 1) % order.length;
    const next = order[after]![0];
    if (played > length - 20) this.load(next);
    if (played < length - FADE.rotate / 2 || !this.buffers.get(next)) return;
    this.stop(now, FADE.rotate);
    this.step = after;
    this.turn++;
    this.heard = 0;
    this.positions.delete(next); // each turn starts from the top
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

  /** A baked note where there is one. Null: it is on its way, and this one goes unplayed. */
  private sample(name: InstrumentName, zone: number): Clip | null {
    const key = `${name}:${zone}`;
    const baked = clipOf(`@${key}`);
    if (baked) return baked;
    if (onItsWay(`@${key}`)) return null;
    let buffer = this.samples.get(key);
    if (!buffer) {
      const data = renderInstrument(name, zone);
      buffer = this.ctx!.createBuffer(1, data.length, RENDER_RATE);
      buffer.getChannelData(0).set(data);
      this.samples.set(key, buffer);
    }
    return { buffer, start: 0, dur: buffer.duration };
  }

  /** The place's sparse notes, on the beat grid and chords of the piece that is playing. */
  private writeLayer(now: number, until: number): void {
    const deck = this.deck;
    if (!deck || (deck.id !== 'rest' && deck.id !== 'bench' && deck.id !== 'grotto' && deck.id !== 'titan')) return;
    const rest = deck.id === 'rest';
    const track = PIECES[deck.id];
    const chart = track.chart!.split('|');
    const meter = track.meter!;
    const loop = track.loop;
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
      if (this.urgent && deck.id === 'titan') {
        if (this.urgentFrom < 0) this.urgentFrom = deck.beat;
        for (const n of urgentNotes(chord, deck.beat, meter, deck.beat - this.urgentFrom)) {
          this.pluck(deck.gain, n.inst, n.midi, at + n.late * beatLength, n.beats * beatLength, n.vel, URGENT);
        }
      }
    }
  }

  private pluck(out: AudioNode, name: InstrumentName, midi: number, at: number, length: number, vel: number, layer = LAYER[this.setting.motif]): void {
    const ctx = this.ctx!;
    const inst = INSTRUMENTS[name];
    const zone = zoneFor(name, midi);
    const clip = this.sample(name, zone);
    if (!clip) return;
    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;
    src.loop = !!inst.loop;
    src.loopStart = clip.start;
    src.loopEnd = clip.start + clip.dur;
    const rate = Math.pow(2, (midi - zone) / 12);
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    const level = vel * inst.level * layer;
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
    const end = Math.max(attack, length) + release * 2;
    src.start(at, clip.start);
    // Its neighbour in the pack must never be heard.
    src.stop(at + (inst.loop ? end : Math.min(end, clip.dur / rate)));
  }

  private load(id: TrackId): void {
    const ctx = this.ctx;
    if (!ctx || this.buffers.has(id)) return;
    const failedAt = this.broken.get(id);
    if (failedAt !== undefined && ctx.currentTime - failedAt < RETRY) return;
    this.buffers.set(id, null);
    const ready = this.early?.id === id ? this.early.buffer : decode(ctx, id, id === this.wanted());
    if (this.early?.id === id) this.early = null;
    ready.then(
      (buffer) => {
        if (this.ctx !== ctx || !this.buffers.has(id)) return;
        this.broken.delete(id);
        this.buffers.set(id, buffer);
      },
      () => {
        if (this.ctx !== ctx) return;
        this.buffers.delete(id);
        this.broken.set(id, ctx.currentTime);
      },
    );
  }

  private start(id: TrackId, at: number): void {
    const ctx = this.ctx!;
    const loop = PIECES[id].loop;
    const offset = (this.positions.get(id) ?? 0) % loop;
    try {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(HALF, at + this.fadeIn / 2);
      gain.gain.linearRampToValueAtTime(1, at + this.fadeIn);
      // The workshop pieces go through the place's room; the others play as mastered.
      const own = id === 'title' || id === 'fever' || id === 'dig' || id === 'titan' || !this.room;
      gain.connect(own ? this.out! : this.room!.input);
      const src = ctx.createBufferSource();
      src.buffer = this.buffers.get(id)!;
      src.loop = true;
      src.loopStart = LOOP_START;
      src.loopEnd = LOOP_START + loop;
      src.connect(gain);
      src.onended = () => {
        src.disconnect();
        gain.disconnect();
      };
      src.start(at, LOOP_START + offset);
      this.deck = { id, src, gain, startAt: at, offset, since: at, beat: 0 };
      this.fadeIn = FADE.resume;
      this.trim();
    } catch {
      this.buffers.delete(id);
      this.broken.set(id, ctx.currentTime);
    }
  }

  /** Fade the playing piece out from `at`, remembering where it was. */
  private stop(at: number, fade: number): void {
    const deck = this.deck;
    if (!deck) return;
    this.deck = null;
    const ran = Math.max(0, at - deck.startAt);
    this.positions.set(deck.id, (deck.offset + ran) % PIECES[deck.id].loop);
    if (deck.id === this.setting.order[this.step]![0]) this.heard += Math.max(0, at - deck.since);
    try {
      const g = deck.gain.gain;
      const value = g.value;
      // Anchor the fade here: without an event at `at`, the ramp would start from the last one.
      g.cancelScheduledValues(at);
      g.setValueAtTime(value, at);
      g.linearRampToValueAtTime(value * HALF, at + fade / 2);
      g.linearRampToValueAtTime(0, at + fade);
      deck.src.stop(at + fade + 0.05);
    } catch {
      // A source that already ended needs nothing.
    }
  }

  /** Decoded audio is large: keep only what is playing or may be needed next. */
  private trim(): void {
    const keep = new Set<TrackId>([this.wanted()]);
    const { order } = this.setting;
    if (this.scene !== 'dig') keep.add(order[this.step]![0]);
    if (this.scene === 'game') {
      keep.add('fever');
      // The recording this turn leads to is kept too.
      keep.add(order[(this.step + 1) % order.length]![0]);
    }
    for (const [id, buffer] of this.buffers) if (buffer && !keep.has(id)) this.buffers.delete(id);
  }
}
