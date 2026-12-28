/**
 * Mix every cue and every note of the places' layer once, here, so the game never has to.
 *
 *     node sfx/bake.mjs [--check DIR [--list]]
 *
 * Runs the recipes of src/audio/cues.ts and instruments.ts over the recorded stems and writes
 * src/assets/sfx/pack-*.mp3 and packs.ts. Run it again after changing a cue, a stem or an
 * instrument. --check also writes each cue as a wav and what was asked of it, for sfx/check.py; --list prints them.
 * Needs ffmpeg.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = join(ROOT, 'src/assets/sfx');
const RATE = 48000;
const BAND_RATE = 32000; // the coded band sounds as it always did
const GAP = 0.06;
const ROLL = 0.1; // of a looping note, repeated on both sides of it
const BITRATE = { band: '64k', more: '80k', world: '80k', titan: '80k', vault: '80k' };
/** A Titan's own throat and fall: a pack for each of the eight, one behind the other in a single file. */
const THROAT = /^titan(Intro|Phase|Held|Grunt|Hurt|Break|Yield)$/;
const THROAT_RATE = '72k';
/** Heard only where skins are won. */
const VAULT = /^(vault|reel|roll|crate|dust|skin(?!Blow))/;
/** Emptied first, so that no take of yesterday is measured today. */
const check = process.argv.includes('--check') ? process.argv[process.argv.indexOf('--check') + 1] : null;

const INTRO = ['introDusk', 'introFlash', 'introSweep', 'introRise', 'introImpact', 'logo'];
/** What the first minute of play can ask for. */
const FIRST = [
  'uiTap', 'uiPress', 'uiOpen', 'uiClose', 'uiTick', 'denied', 'step', 'reward', 'claim', 'buy', 'whoosh', 'thud',
  'whooshLight', 'whooshHeavy', 'rockLayer', 'miss', 'good', 'perfect', 'jackpot', 'splitStone', 'splitTail', 'splitCommon', 'splitRare', 'splitEpic',
  'splitMythic', 'splitGold', 'splitBig', 'crystalCommon', 'crystalRare', 'spawnRare', 'spawnEpic', 'coin', 'gem',
  'buddyChip', 'ladder0', 'ladder1', 'ladder2', 'ladder3', 'ladder4', 'ladder5', 'patternLook', 'upHammer', 'upLuck',
  'upChisel', 'sell', 'levelUp', 'streakLost', 'streakDrop', 'goalTick', 'goalDone', 'equipHammer', 'tabTick', 'countUp', 'skillLearn', 'skinBlow',
];

if (check) {
  mkdirSync(check, { recursive: true });
  for (const n of readdirSync(check)) if (n.endsWith('.wav')) rmSync(join(check, n));
}
const tmp = join(tmpdir(), `bake-${process.pid}`);
mkdirSync(tmp, { recursive: true });
const bundle = join(tmp, 'recipes.mjs');
await build({
  stdin: {
    contents: `export { CUES, renderCue, setStem, STEM_NAMES } from './src/audio/cues';
      export { INSTRUMENTS, renderInstrument } from './src/audio/instruments';
      export { LAYER_INSTRUMENTS } from './src/audio/score';
      export { loudness, setRenderRate } from './src/audio/synth';
      export { TAKES } from './src/assets/sfx/takes';`,
    resolveDir: ROOT, loader: 'ts',
  },
  bundle: true, format: 'esm', outfile: bundle, logLevel: 'error',
});
const { CUES, renderCue, setStem, STEM_NAMES, INSTRUMENTS, renderInstrument, LAYER_INSTRUMENTS, TAKES, loudness, setRenderRate } = await import(bundle);

const ff = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 });
const floats = (buf) => new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + (buf.byteLength & ~3)));
const bytes = (data) => Buffer.from(data.buffer, data.byteOffset, data.byteLength);

setRenderRate(RATE);
for (const name of STEM_NAMES) {
  setStem(name, floats(ff(['-i', join(OUT, `${name}.mp3`), '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'])));
}

/** Quiet tails are cut where nobody can hear them. */
function trimmed(d, rate = RATE) {
  let n = d.length;
  while (n > rate * 0.05 && Math.abs(d[n - 1]) < 0.0006) n--;
  const out = d.slice(0, Math.min(d.length, n + 160));
  for (let i = 0; i < 160 && i < out.length; i++) out[out.length - 1 - i] *= i / 160;
  return out;
}

const packs = { intro: [], first: [], more: [], vault: [], world: [], titan: [], band: [] };
const throats = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`titan${i + 1}`, []]));
const rows = [];
/** Cues with a floor under them: two at once are one too many (sound.ts takes it from the later one). */
const deep = [];
function bottomOf(d) {
  // One pole after another at 120 Hz: how much of the energy lies under it.
  const k = 1 - Math.exp((-2 * Math.PI * 120) / RATE);
  let a = 0, b = 0, low = 0, all = 0;
  for (const x of d) {
    a += k * (x - a);
    b += k * (a - b);
    low += b * b;
    all += x * x;
  }
  return low / all;
}
for (const [name, def] of Object.entries(CUES)) {
  // Long, and never asked for before their recorded takes are in.
  if (name in TAKES && name.startsWith('skin')) {
    // Measured as it is heard: the recording, and beside it what stands in for it.
    if (check) {
      ff(['-i', join(OUT, 'takes', `${name}_0.mp3`), '-ac', '1', '-ar', String(RATE), '-c:a', 'pcm_f32le', '-af', 'pan=mono|c0=0.5*c0+0.5*c1', join(check, `${name}_0.wav`)]);
      const data = trimmed(renderCue(name, 0));
      ff(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', join(check, `${name}_standin.wav`)], bytes(data));
    }
    continue;
  }
  const pack = INTRO.includes(name) ? 'intro' : FIRST.includes(name) ? 'first' : /^(titan|duel)/.test(name) ? 'titan' : /^(arrival|boss|mineBoss|buddy(?!Chip)|egg)/.test(name) ? 'world' : VAULT.test(name) ? 'vault' : 'more';
  // Cues with recorded takes only need one stand-in until those arrive.
  const count = def.steps ?? (name in TAKES ? 1 : def.variants ?? 1);
  for (let v = 0; v < count; v++) {
    const data = trimmed(renderCue(name, v));
    // Takes of a throat are written Titan by Titan.
    if (THROAT.test(name)) throats[`titan${Math.floor((v * 8) / count) + 1}`].push({ key: `${name}:${v}`, data });
    else packs[pack].push({ key: `${name}:${v}`, data });
    if (v === 0 && def.lufs !== undefined && bottomOf(data) > 0.06) deep.push(name);
    let peak = 0;
    for (const x of data) peak = Math.max(peak, Math.abs(x));
    rows.push({ name, v, pack, seconds: data.length / RATE, peak: 20 * Math.log10(peak), lufs: loudness(data) });
    if (check) {
      ff(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', join(check, `${name}_${v}.wav`)], bytes(data));
    }
  }
}
setRenderRate(BAND_RATE);
for (const name of LAYER_INSTRUMENTS) {
  for (const zone of INSTRUMENTS[name].zones) {
    const data = renderInstrument(name, zone);
    packs.band.push({ key: `@${name}:${zone}`, data: INSTRUMENTS[name].loop ? data : trimmed(data, BAND_RATE), loop: !!INSTRUMENTS[name].loop });
  }
}

// The beep that shows where a decoder really puts the start.
const beep = (rate) => {
  const mark = new Float32Array(rate * 0.16);
  for (let i = 0; i < rate / 100; i++) mark[rate * 0.05 + i] = 0.9 * Math.sin((2 * Math.PI * 1000 * i) / rate);
  return mark;
};
const lands = (d) => d.findIndex((x) => Math.abs(x) > 0.3);
const lines = [];
let total = 0;
const voices = [];
const slices = [];
for (const [pack, items] of Object.entries({ ...packs, ...throats })) {
  const rate = pack === 'band' ? BAND_RATE : RATE;
  const mark = beep(rate);
  const parts = [mark];
  let at = mark.length;
  const table = [];
  for (const { key, data, loop } of items) {
    const roll = loop ? rate * ROLL : 0;
    if (roll) parts.push(data.slice(-roll));
    table.push([key, (at + roll) / rate, data.length / rate]);
    parts.push(data);
    if (roll) parts.push(data.slice(0, roll));
    const gap = new Float32Array(Math.round(rate * GAP));
    parts.push(gap);
    at += data.length + roll * 2 + gap.length;
  }
  const all = new Float32Array(at);
  let k = 0;
  for (const p of parts) {
    all.set(p, k);
    k += p.length;
  }
  const file = pack in throats ? join(tmp, `${pack}.mp3`) : join(OUT, `pack-${pack}.mp3`);
  ff(['-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', pack in throats ? THROAT_RATE : BITRATE[pack] ?? '96k', '-abr', '1',
    '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', file], bytes(all));
  // How far is the decoded file from what went in, once the beep has been lined up?
  const back = floats(ff(['-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(rate), '-']));
  const size = statSync(file).size;
  if (pack in throats) {
    slices.push(`  ${pack}: [${voices.reduce((n, v) => n + v.length, 0)}, ${voices.reduce((n, v) => n + v.length, 0) + size}],`);
    voices.push(readFileSync(file));
  }
  total += size;
  console.log(`${pack.padEnd(6)} ${items.length} sounds, ${(at / rate).toFixed(1)} s, ${(size / 1000).toFixed(0)} kB, decoder shift ${lands(back) - lands(mark)} samples`);
  lines.push(`  ${pack}: {`, ...table.map(([key, s, d]) => `    '${key}': [${s.toFixed(4)}, ${d.toFixed(4)}],`), '  },');
}
writeFileSync(join(OUT, 'pack-voices.mp3'), Buffer.concat(voices));
writeFileSync(join(OUT, 'packs.ts'), [
  '// Generated by sfx/bake.mjs. Do not edit by hand.', '',
  '/** Where the opening beep of every pack crosses 0.3 before encoding (seconds). */',
  `export const MARK_AT = ${(lands(beep(RATE)) / RATE).toFixed(6)};`, '',
  '/** Cues with a floor under 120 Hz: two of them at once would only boom. */',
  `export const DEEP: ReadonlySet<string> = new Set([${deep.map((n) => `'${n}'`).join(', ')}]);`, '',
  '/** Packs that lie in pack-voices.mp3, one behind the other: their bytes. */',
  'export const SLICES = {', ...slices, '} as const;', '',
  '/** audio/stems/pack-<name>.mp3: start and length of every sound in it, in seconds. */',
  'export const PACKS = {', ...lines, '} as const;', '',
].join('\n'));
if (check) {
  // What was asked for, beside what came out: sfx/check.py compares the two.
  writeFileSync(join(check, 'cues.json'), JSON.stringify(Object.fromEntries(Object.entries(CUES).map(([k, { render, ...def }]) => [k, def]))));
}
if (check && process.argv.includes('--list')) for (const r of rows) console.log(`${r.name}:${r.v}`.padEnd(18), r.pack.padEnd(6), `${r.seconds.toFixed(2)} s  peak ${r.peak.toFixed(1)} dBFS  ${r.lufs.toFixed(1)} LUFS`);
const all = readdirSync(OUT).filter((n) => n.endsWith('.mp3')).length;
console.log(`total ${(total / 1000).toFixed(0)} kB in ${Object.keys(packs).length + 1} packs; ${all} files in the folder`);
rmSync(tmp, { recursive: true });
