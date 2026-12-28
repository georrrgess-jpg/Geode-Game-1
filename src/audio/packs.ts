/**
 * The cues and the band's notes, mixed ahead of time by sfx/bake.mjs from the very recipes in
 * cues.ts and instruments.ts, and shipped as a few files under audio/stems/. The browser only
 * decodes them. A pack that cannot be had is reported as failed, and its sounds are synthesised.
 */
import { DEEP, MARK_AT, PACKS, SLICES } from '../assets/sfx/packs';
import { PLACES } from '../assets/sfx/places';
import { decodeAudio, fetchAudio } from './files';

export interface Clip {
  buffer: AudioBuffer;
  /** Where it starts in the buffer, and how long it is (seconds). */
  start: number;
  dur: number;
}

export type PackName = keyof typeof PACKS;
export type PlaceName = keyof typeof PLACES;

/** Several small files in one: fetched whole, kept as bytes, and decoded a slice at a time. */
const wholes = new Map<string, Promise<ArrayBuffer>>();
async function slice(file: string, [from, to]: readonly [number, number]): Promise<ArrayBuffer> {
  let job = wholes.get(file);
  if (!job) {
    wholes.set(file, (job = fetchAudio(`stems/${file}.mp3`)));
    job.catch(() => wholes.delete(file));
  }
  return (await job).slice(from, to);
}


/** The blows and finds keep their edge; the long tail of the rest is kept a third smaller in memory. */
const RATE: Partial<Record<PackName, number>> = { first: 48000 };
const PLAIN_RATE = 32000;
const clips = new Map<string, Clip>();
const state = new Map<PackName, 'loading' | 'failed'>();
const home = new Map<string, PackName>();
for (const [pack, table] of Object.entries(PACKS)) for (const key of Object.keys(table)) home.set(key, pack as PackName);

/** Have the Titans' file at hand; which one of them speaks is decoded when it wakes. */
export const fetchThroats = (): Promise<void> => slice('pack-voices', [0, 0]).then(() => {}, () => {});

const bytesFor = (name: PackName): Promise<ArrayBuffer> =>
  name in SLICES ? slice('pack-voices', SLICES[name as keyof typeof SLICES]) : fetchAudio(`stems/pack-${name}.mp3`);

/** Every pack opens with a short beep: where it lands tells how much silence the decoder added. */
function shiftOf(buffer: AudioBuffer): number {
  const d = buffer.getChannelData(0);
  const limit = Math.min(d.length, Math.floor(buffer.sampleRate * 0.35));
  for (let i = 0; i < limit; i++) if (Math.abs(d[i]!) > 0.3) return i / buffer.sampleRate - MARK_AT;
  return 0;
}

/** The two loops of a place's air. Not kept here: a place is left for long. */
export async function loadPlace(name: PlaceName, ctx: BaseAudioContext): Promise<Clip[]> {
  let decoder = ctx;
  try {
    decoder = new OfflineAudioContext(1, 1, PLAIN_RATE);
  } catch {
    // none here, or refused: the live one decodes
  }
  const { bytes, loops } = PLACES[name];
  const buffer = await decodeAudio(decoder, await slice('pack-places', bytes));
  const shift = shiftOf(buffer);
  return Object.values(loops).map(([start, dur]) => ({ buffer, start: Math.max(0, start + shift), dur }));
}

export async function loadPack(name: PackName, fallback: BaseAudioContext | null, urgent = false): Promise<boolean> {
  if (state.get(name) === 'loading') return true;
  state.set(name, 'loading');
  try {
    let decoder: BaseAudioContext | null = fallback;
    if (typeof OfflineAudioContext === 'function') {
      try {
        decoder = new OfflineAudioContext(1, 1, RATE[name] ?? PLAIN_RATE);
      } catch {
        // The live context decodes at its own rate instead.
      }
    }
    if (!decoder) throw new Error('no decoder');
    const buffer = await decodeAudio(decoder, await bytesFor(name), urgent);
    const shift = shiftOf(buffer);
    for (const [key, [start, dur]] of Object.entries(PACKS[name] as Record<string, readonly [number, number]>)) {
      clips.set(key, { buffer, start: Math.max(0, start + shift), dur });
    }
    return true;
  } catch {
    state.set(name, 'failed');
    return false;
  }
}

/** A cue take ("good:2") or a note of the band ("@bell:72"), once its pack is in. */
export const clipOf = (key: string): Clip | null => clips.get(key) ?? null;

/** It has a floor under 120 Hz (measured by the bake). */
export const isDeep = (cue: string): boolean => DEEP.has(cue);

/** Its pack may still arrive: better a missed sound than a stutter. */
export function onItsWay(key: string): boolean {
  const pack = home.get(key);
  return pack !== undefined && state.get(pack) !== 'failed';
}
