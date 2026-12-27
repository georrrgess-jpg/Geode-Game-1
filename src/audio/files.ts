/**
 * Audio ships as files beside index.html (audio/**, see vite.config.ts) and is fetched only when
 * wanted. Anything that cannot be had (a page opened from disk, a sandbox, a lost connection)
 * rejects here, and the caller falls back to synthesis.
 */
import { TAKES } from '../assets/sfx/takes';
import { bytesOf, fetchRaw } from '../shared/pack';

/** The build ships takes and stems in packs (vite.config.ts); the dev server serves them one by one. */
function packFor(path: string): string | null {
  const take = /^takes\/([A-Za-z]+)_/.exec(path);
  if (take) return `takes-${(TAKES as Record<string, { group: string }>)[take[1]!]?.group ?? 'core'}`;
  return path.startsWith('stems/') && !path.startsWith('stems/pack-') ? 'stems' : null;
}

const packs = new Map<string, Promise<Record<string, string>>>();

function openPack(name: string): Promise<Record<string, string>> {
  let job = packs.get(name);
  if (!job) {
    packs.set(name, (job = fetchRaw(`audio/pack/${name}.json`)));
    job.catch(() => packs.delete(name));
  }
  return job;
}

export async function fetchAudio(path: string): Promise<ArrayBuffer> {
  // fetch() refuses file: URLs, noisily; do not even ask.
  if (typeof location !== 'undefined' && location.protocol === 'file:') throw new Error('no files from disk');
  const pack = import.meta.env?.PROD ? packFor(path) : null;
  if (pack) {
    const data = (await openPack(pack))[path];
    if (!data) throw new Error(`audio missing: ${path}`);
    return bytesOf(data).buffer;
  }
  const url = typeof document === 'undefined' ? `audio/${path}` : new URL(`audio/${path}`, document.baseURI).href;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`audio ${res.status}: ${path}`);
  return res.arrayBuffer();
}

interface Decoding {
  run: () => Promise<void>;
  urgent: boolean;
  asked: number;
}

const queue: Decoding[] = [];
let decoding = false;
let isCalm: () => boolean = () => true;
/** Someone who never stops tapping still gets the sound in the end. */
const PATIENCE = 20_000;
const LOOK_AGAIN = 120;

/** Tell the decoder when play has a quiet moment. */
export function decodeWhen(calm: () => boolean): void {
  isCalm = calm;
}

function pump(): void {
  if (decoding || !queue.length) return;
  const first = queue.find((d) => d.urgent) ?? queue[0]!;
  if (!first.urgent && !isCalm() && Date.now() - first.asked < PATIENCE) {
    decoding = true;
    setTimeout(() => {
      decoding = false;
      pump();
    }, LOOK_AGAIN);
    return;
  }
  queue.splice(queue.indexOf(first), 1);
  decoding = true;
  void first.run().finally(() => {
    decoding = false;
    pump();
  });
}

/** One at a time, and only while nobody is striking, unless what is on screen waits for it. */
export function decodeAudio(ctx: BaseAudioContext, data: ArrayBuffer, urgent = false): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    queue.push({
      urgent,
      asked: Date.now(),
      run: () => new Promise<AudioBuffer>((done, fail) => {
        // Older Safari only knows the callback form; newer browsers report through both.
        ctx.decodeAudioData(data, done, fail)?.catch(fail);
      }).then(resolve, reject),
    });
    pump();
  });
}

/**
 * Round robin without repeats: every index is used once before any comes back, in a fresh order
 * each round, and a round never opens on the one that closed the last.
 */
export function createBag(size: number, rand: () => number = Math.random): () => number {
  let left: number[] = [];
  let last = -1;
  return () => {
    if (size <= 1) return 0;
    if (!left.length) {
      left = Array.from({ length: size }, (_, i) => i);
      for (let i = left.length - 1; i > 0; i--) {
        const k = Math.floor(rand() * (i + 1));
        [left[i], left[k]] = [left[k]!, left[i]!];
      }
      // Taken from the end.
      if (left[left.length - 1] === last) left.unshift(left.pop()!);
    }
    last = left.pop()!;
    return last;
  };
}

export interface Take {
  buffer: AudioBuffer;
  /** Silence the MP3 codec put in front: playback starts after it, so hits land on time. */
  offset: number;
}

export type TakeGroup = (typeof TAKES)[keyof typeof TAKES]['group'];

export interface TakeLibrary {
  /** Fetch and decode a group once; a take that fails just leaves its cue synthesised. */
  load(group: TakeGroup): void;
  /** The next recorded take of a cue, or null while there is none. */
  pick(cue: string): Take | null;
}

/** Takes are kept at this rate, whatever the speakers run at. */
const TAKE_RATE = 32000;

function leadIn(buffer: AudioBuffer): number {
  const d = buffer.getChannelData(0);
  const limit = Math.min(d.length, buffer.sampleRate * 0.1);
  let i = 0;
  while (i < limit && Math.abs(d[i]!) < 0.002) i++;
  return i < limit ? Math.max(0, i / buffer.sampleRate - 0.002) : 0;
}

export function createTakeLibrary(): TakeLibrary {
  const ready = new Map<string, { takes: Take[]; next: () => number }>();
  const started = new Set<TakeGroup>();
  return {
    load(group) {
      if (started.has(group) || typeof OfflineAudioContext !== 'function') return;
      let decoder: BaseAudioContext;
      try {
        decoder = new OfflineAudioContext(2, 1, TAKE_RATE);
      } catch {
        return;
      }
      started.add(group);
      const cues = Object.entries(TAKES).filter(([, t]) => t.group === group);
      // One cue after another: the network and the decoder are shared with the music.
      void cues.reduce(
        (before, [cue, { count }]) => before.then(async () => {
          try {
            const takes = await Promise.all(Array.from({ length: count }, async (_, i) => {
              const buffer = await decodeAudio(decoder, await fetchAudio(`takes/${cue}_${i}.mp3`));
              return { buffer, offset: leadIn(buffer) };
            }));
            ready.set(cue, { takes, next: createBag(takes.length) });
          } catch {
            // Synthesised instead. A later load of the group tries again.
            started.delete(group);
          }
        }),
        Promise.resolve(),
      );
    },
    pick(cue) {
      const set = ready.get(cue);
      return set ? set.takes[set.next()]! : null;
    },
  };
}
