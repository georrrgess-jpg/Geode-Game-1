/**
 * The air of a place: river and birds, surf, drips. Two loops of different length side by side, so that
 * they never start over together, very quiet and under the music (they duck with it). sfx/ambience.py makes them;
 * where they cannot be had a plain wind stands in for them.
 */
import { loadPlace, type Clip, type PlaceName } from './packs';

/** Brings the loops (-28 LUFS in the file) to -40 LUFS at the speaker, with the master gain of sound.ts behind it. */
const AIR_GAIN = 0.272;
/** One place breathes out while the next breathes in (seconds). */
const FADE = 1.5;
/** Pitch of the wind that stands in, place by place (Hz). */
const WIND = [700, 900, 520, 420, 760, 300, 380, 560, 820, 340];

export interface Air {
  /** Be in this place (1 to 9, 10 the Deep Dig, 0 nowhere), at this level of the effects. */
  go(ctx: BaseAudioContext, out: AudioNode, place: number, level: number): void;
}

interface Bed {
  gain: GainNode;
  srcs: AudioBufferSourceNode[];
}

/** A soft wind that meets itself: four seconds, its end folded over its start. */
function wind(ctx: BaseAudioContext, f: number): Clip {
  const rate = 16000;
  const n = rate * 4;
  const fold = rate / 2;
  const buffer = ctx.createBuffer(1, n, rate);
  const d = buffer.getChannelData(0);
  const k = 1 - Math.exp((-2 * Math.PI * f) / rate);
  const h = 1 - Math.exp((-2 * Math.PI * f * 0.4) / rate);
  let a = 0;
  let b = 0;
  for (let i = 0; i < n + fold; i++) {
    a += k * (Math.random() * 2 - 1 - a);
    b += h * (a - b);
    const y = (a - b) * 0.22;
    if (i < fold) d[i] = y * Math.sin((i / fold) * Math.PI * 0.5);
    else if (i < n) d[i] = y;
    else d[i - n]! += y * Math.cos(((i - n) / fold) * Math.PI * 0.5);
  }
  return { buffer, start: 0, dur: n / rate };
}

export function createAir(): Air {
  let here = 0;
  let bed: Bed | null = null;
  /** Counts the moves: a loop that arrives after the next move is not wanted. */
  let move = 0;

  function leave(ctx: BaseAudioContext): void {
    if (!bed) return;
    const { gain, srcs } = bed;
    bed = null;
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, FADE / 4);
    for (const s of srcs) s.stop(now + FADE);
    srcs[0]!.onended = () => gain.disconnect();
  }

  function enter(ctx: BaseAudioContext, out: AudioNode, clips: Clip[], level: number): void {
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(level * AIR_GAIN, now, FADE / 3);
    gain.connect(out);
    const srcs = clips.map((c, i) => {
      const s = ctx.createBufferSource();
      s.buffer = c.buffer;
      s.loop = true;
      s.loopStart = c.start;
      s.loopEnd = c.start + c.dur;
      s.connect(gain);
      // The second is met somewhere in the middle.
      s.start(now, c.start + (i ? c.dur * 0.4 : 0));
      return s;
    });
    bed = { gain, srcs };
  }

  return {
    go(ctx, out, place, level) {
      if (place === here) {
        if (bed) bed.gain.gain.setTargetAtTime(level * AIR_GAIN, ctx.currentTime, 0.1);
        return;
      }
      here = place;
      const mine = ++move;
      leave(ctx);
      if (!place) return;
      const name = `place${place}` as PlaceName;
      void loadPlace(name, ctx).catch(() => [wind(ctx, WIND[place - 1] ?? 500)]).then((clips) => {
        if (mine === move) enter(ctx, out, clips, level);
      }).catch(() => {
        // A place without air is still a place.
      });
    },
  };
}
