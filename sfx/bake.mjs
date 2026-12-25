/**
 * Mix every cue and every note of the places' layer once, here, so the game never has to.
 *
 *     node sfx/bake.mjs [--check DIR]
 *
 * Runs the recipes of src/audio/cues.ts and instruments.ts over the recorded stems and writes
 * src/assets/sfx/pack-*.mp3 and packs.ts. Run it again after changing a cue, a stem or an
 * instrument. --check also writes each cue as a wav and prints length, peak and loudness.
 * Needs ffmpeg.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = join(ROOT, 'src/assets/sfx');
const RATE = 32000;
const GAP = 0.06;
const ROLL = 0.1; // of a looping note, repeated on both sides of it
const BITRATE = '64k';
const check = process.argv.includes('--check') ? process.argv[process.argv.indexOf('--check') + 1] : null;

const INTRO = ['introDusk', 'introFlash', 'introSweep', 'introRise', 'introImpact', 'logo'];
/** What the first minute of play can ask for. */
const FIRST = [
  'uiTap', 'uiPress', 'uiOpen', 'uiClose', 'uiTick', 'denied', 'step', 'reward', 'claim', 'buy', 'whoosh', 'thud',
  'miss', 'good', 'perfect', 'strikeBody', 'jackpot', 'splitStone', 'splitTail', 'splitCommon', 'splitRare', 'splitEpic',
  'splitMythic', 'splitGold', 'splitBig', 'crystalCommon', 'crystalRare', 'spawnRare', 'spawnEpic', 'coin', 'gem',
  'buddyChip', 'ladder0', 'ladder1', 'ladder2', 'ladder3', 'ladder4', 'ladder5', 'patternLook', 'upHammer', 'upLuck',
  'upChisel', 'sell', 'levelUp', 'streakLost', 'streakDrop', 'goalTick', 'goalDone', 'equipHammer',
];

const tmp = join(tmpdir(), `bake-${process.pid}`);
mkdirSync(tmp, { recursive: true });
const bundle = join(tmp, 'recipes.mjs');
await build({
  stdin: {
    contents: `export { CUES, renderCue, setStem, STEM_NAMES } from './src/audio/cues';
      export { INSTRUMENTS, renderInstrument } from './src/audio/instruments';
      export { LAYER_INSTRUMENTS } from './src/audio/score';
      export { loudness } from './src/audio/synth';
      export { TAKES } from './src/assets/sfx/takes';`,
    resolveDir: ROOT, loader: 'ts',
  },
  bundle: true, format: 'esm', outfile: bundle, logLevel: 'error',
});
const { CUES, renderCue, setStem, STEM_NAMES, INSTRUMENTS, renderInstrument, LAYER_INSTRUMENTS, TAKES, loudness } = await import(bundle);

const ff = (args, input) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 });
const floats = (buf) => new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + (buf.byteLength & ~3)));
const bytes = (data) => Buffer.from(data.buffer, data.byteOffset, data.byteLength);

for (const name of STEM_NAMES) {
  setStem(name, floats(ff(['-i', join(OUT, `${name}.mp3`), '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'])));
}

/** Quiet tails are cut where nobody can hear them. */
function trimmed(d) {
  let n = d.length;
  while (n > RATE * 0.05 && Math.abs(d[n - 1]) < 0.0006) n--;
  const out = d.slice(0, Math.min(d.length, n + 160));
  for (let i = 0; i < 160 && i < out.length; i++) out[out.length - 1 - i] *= i / 160;
  return out;
}

const packs = { intro: [], first: [], more: [], world: [], titan: [], band: [] };
const rows = [];
for (const [name, def] of Object.entries(CUES)) {
  // Long, and never asked for before their recorded takes are in.
  if (name in TAKES && (name.startsWith('skin') || name === 'vaultDoor')) continue;
  const pack = INTRO.includes(name) ? 'intro' : FIRST.includes(name) ? 'first' : name.startsWith('titan') ? 'titan' : /^(arrival|boss)/.test(name) ? 'world' : 'more';
  // Cues with recorded takes only need one stand-in until those arrive.
  const count = def.steps ?? (name in TAKES ? 1 : def.variants ?? 1);
  for (let v = 0; v < count; v++) {
    const data = trimmed(renderCue(name, v));
    packs[pack].push({ key: `${name}:${v}`, data });
    let peak = 0;
    for (const x of data) peak = Math.max(peak, Math.abs(x));
    rows.push({ name, v, pack, seconds: data.length / RATE, peak: 20 * Math.log10(peak), lufs: loudness(data) });
    if (check) {
      mkdirSync(check, { recursive: true });
      ff(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', join(check, `${name}_${v}.wav`)], bytes(data));
    }
  }
}
for (const name of LAYER_INSTRUMENTS) {
  for (const zone of INSTRUMENTS[name].zones) {
    const data = renderInstrument(name, zone);
    packs.band.push({ key: `@${name}:${zone}`, data: INSTRUMENTS[name].loop ? data : trimmed(data), loop: !!INSTRUMENTS[name].loop });
  }
}

// The beep that shows where a decoder really puts the start.
const mark = new Float32Array(RATE * 0.16);
for (let i = 0; i < 320; i++) mark[RATE * 0.05 + i] = 0.9 * Math.sin((2 * Math.PI * 1000 * i) / RATE);
let markAt = 0;
const lines = [];
let total = 0;
for (const [pack, items] of Object.entries(packs)) {
  const parts = [mark];
  let at = mark.length;
  const table = [];
  for (const { key, data, loop } of items) {
    const roll = loop ? RATE * ROLL : 0;
    if (roll) parts.push(data.slice(-roll));
    table.push([key, (at + roll) / RATE, data.length / RATE]);
    parts.push(data);
    if (roll) parts.push(data.slice(0, roll));
    const gap = new Float32Array(Math.round(RATE * GAP));
    parts.push(gap);
    at += data.length + roll * 2 + gap.length;
  }
  const all = new Float32Array(at);
  let k = 0;
  for (const p of parts) {
    all.set(p, k);
    k += p.length;
  }
  const file = join(OUT, `pack-${pack}.mp3`);
  ff(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', BITRATE, '-abr', '1',
    '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', file], bytes(all));
  if (!markAt) {
    // Measured the way the game does it, on the clean signal.
    while (Math.abs(mark[markAt]) <= 0.3) markAt++;
  }
  // How far is the decoded file from what went in, once the beep has been lined up?
  const back = floats(ff(['-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-']));
  let b = 0;
  while (Math.abs(back[b]) <= 0.3) b++;
  const size = statSync(file).size;
  total += size;
  console.log(`${pack.padEnd(6)} ${items.length} sounds, ${(at / RATE).toFixed(1)} s, ${(size / 1000).toFixed(0)} kB, decoder shift ${b - markAt} samples`);
  lines.push(`  ${pack}: {`, ...table.map(([key, s, d]) => `    '${key}': [${s.toFixed(4)}, ${d.toFixed(4)}],`), '  },');
}
writeFileSync(join(OUT, 'packs.ts'), [
  '// Generated by sfx/bake.mjs. Do not edit by hand.', '',
  '/** Where the opening beep of every pack crosses 0.3 before encoding (seconds). */',
  `export const MARK_AT = ${markAt / RATE};`, '',
  '/** audio/stems/pack-<name>.mp3: start and length of every sound in it, in seconds. */',
  'export const PACKS = {', ...lines, '} as const;', '',
].join('\n'));
if (check) for (const r of rows) console.log(`${r.name}:${r.v}`.padEnd(18), r.pack.padEnd(6), `${r.seconds.toFixed(2)} s  peak ${r.peak.toFixed(1)} dBFS  ${r.lufs.toFixed(1)} LUFS`);
const all = readdirSync(OUT).filter((n) => n.endsWith('.mp3')).length;
console.log(`total ${(total / 1000).toFixed(0)} kB in ${Object.keys(packs).length} packs; ${all} files in the folder`);
rmSync(tmp, { recursive: true });
