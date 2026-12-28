/**
 * What a worn skin adds to a blow by its rarity, over what it does by itself: each rarity one step more
 * than the last, so the hammer in hand feels as rare as it is. All of it is a function of the time since
 * the blow, painted from prebaked dots; it lies behind the words, the needle and the meter.
 */
import { clamp, hash, TAU, type Ctx } from '../render/fxMath';
import { additive, bolt, fleck, rays, ring, scatter, soft, twinkle, warmDots, type TrailStyle } from './skinFx';
import { skinModule } from './skins';
import { mood, type SkinModule } from './skins/_kit';
import { SKIN_RARITIES } from './types';

const HUES = ['#ff4a3d', '#ff8a2b', '#ffc93f', '#4be07a', '#2fd8c8', '#3f9dff', '#a66bff', '#ff6fae'] as const;
const AURORA = ['#3cffc0', '#5ce1ff', '#7f9bff', '#b9f6ff'] as const;
const EMBERS = ['#ff7a12', '#ffb62e'] as const;
/** The skin's own burst is this much larger than its file says. */
export const BURST = 1.3;
/** Embers and starlight stay on the bench this long after a blow (s). */
export const BENCH_SECONDS = 2;

const tierOf = (look: SkinModule): number => SKIN_RARITIES.indexOf(look.def.rarity);
const out = (k: number): number => 1 - (1 - clamp(k, 0, 1)) ** 3;

/** How much of the common star and ring is left beside this skin's own burst. */
export function commonShare(id: string | null): number {
  const look = id ? skinModule(id) : undefined;
  return !look ? 1 : tierOf(look) >= 3 ? 0 : 0.25;
}

/** Every dot the ladder paints with, made when the skin is put on and not at the first blow. */
export function warmLadder(id: string): void {
  const look = skinModule(id);
  if (!look) return;
  const tier = tierOf(look);
  warmDots(['#ffffff', ...(look.trail?.bands ?? [])]);
  if (tier === 2) warmDots(['#b05cf5']);
  if (tier >= 3) warmDots(EMBERS);
  if (tier === 4) warmDots(AURORA);
  if (tier === 5) warmDots([...HUES, ...(look.hues ?? []), '#ffc24a']);
}

const trails = new Map<TrailStyle, TrailStyle>();
/** A Rare trails a short ribbon, the finest a longer one than they were drawn with. */
export function trailOf(look: SkinModule): TrailStyle | undefined {
  if (!look.trail) return undefined;
  let own = trails.get(look.trail);
  if (!own) {
    const tier = tierOf(look);
    trails.set(look.trail, (own = { ...look.trail, life: look.trail.life * (tier <= 1 ? 0.7 : tier >= 3 ? 1.15 : 1) }));
  }
  return own;
}

/** Six points stand up out of the contact, and shatter after 400 ms. */
function crystals(c: Ctx, age: number, u: number, light: string): void {
  if (age < 0.4) {
    const fade = clamp(age / 0.04, 0, 1);
    soft(c, 0, 0, u * 90, light, 0.6 * fade);
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.46;
      const grow = out((age - Math.abs(i - 2.5) * 0.016) / 0.13);
      if (grow <= 0) continue;
      const len = u * (i % 2 ? 78 : 104) * grow;
      const w = u * 13 * Math.min(1, grow * 1.4);
      c.save();
      c.rotate(a + Math.PI / 2);
      c.translate(0, -u * 14);
      const face = (color: string, pts: readonly number[]): void => {
        c.fillStyle = color;
        c.beginPath();
        for (let j = 0; j < pts.length; j += 2) c.lineTo(pts[j]! * w, pts[j + 1]! * len);
        c.closePath();
        c.fill();
      };
      face('#3b0f63', [0, -1.04, 1.25, -0.72, 1, 0.04, -1, 0.04, -1.25, -0.72]);
      face('#9a45ea', [0, -1, -1.02, -0.71, -0.82, 0, -0.2, 0, -0.2, -0.7]);
      face('#e2b8ff', [0, -1, -0.2, -0.7, -0.2, 0, 0.35, 0, 0.35, -0.7]);
      face('#7226bd', [0, -1, 0.35, -0.7, 0.35, 0, 0.82, 0, 1.02, -0.71]);
      c.restore();
    }
    return;
  }
  scatter(0, -u * 50, age - 0.4, 0.5, 16, u * 420, u * 620, 57, (x, y, k, i) => fleck(c, 'shard', x, y, u * (6 + hash(i * 2.9) * 7), i % 2 ? '#d59bff' : '#9a45ea', k, i));
}

/** A curtain of northern light that runs out to both sides. */
function aurora(c: Ctx, age: number, u: number): void {
  if (age >= 1.1) return;
  const k = age / 1.1;
  const fade = clamp(age / 0.08, 0, 1) * (1 - k) ** 1.2;
  const wide = u * (70 + 200 * out(k * 1.5));
  additive(c, () => {
    for (let i = 0; i < 15; i++) {
      const at = i / 7 - 1;
      const x = at * wide;
      const y = -u * 62 + Math.sin(at * 4.6 + age * 5) * u * 24 - u * 30 * k;
      c.save();
      c.translate(x, y);
      c.scale(0.5, 1.7);
      soft(c, 0, 0, u * 56 * (1 - 0.35 * Math.abs(at)), AURORA[i % 4]!, fade * 0.62);
      c.restore();
    }
  });
}

/** Its own stars, joined line by line, for half a second. */
function constellation(c: Ctx, points: readonly (readonly [number, number])[], age: number, u: number): void {
  const life = 0.85;
  if (age < 0.06 || age >= life) return;
  const fade = clamp((life - age) / 0.25, 0, 1);
  const drawn = ((age - 0.06) / 0.28) * (points.length - 1);
  const size = u * 250;
  const at = (i: number): readonly [number, number] => [(points[i]![0] - 0.5) * size, (points[i]![1] - 0.5) * size - u * 50];
  const base = c.globalAlpha;
  c.globalAlpha = base * fade * 0.85;
  c.strokeStyle = '#dff6ff';
  c.lineWidth = Math.max(1, u * 2.6);
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i < points.length && i <= drawn + 1; i++) {
    const [x, y] = at(i);
    if (!i) c.moveTo(x, y);
    else {
      const part = clamp(drawn - i + 1, 0, 1);
      const [px, py] = at(i - 1);
      c.lineTo(px + (x - px) * part, py + (y - py) * part);
    }
  }
  c.stroke();
  c.globalAlpha = base;
  for (let i = 0; i < points.length && i <= drawn; i++) {
    const [x, y] = at(i);
    twinkle(c, x, y, u * (i % 3 ? 9 : 14), '#5ce1ff', fade, 0.2 * i);
  }
}

/** The next of eight hues at each blow; all of them at the eighth Perfect in a row. */
function firstLight(c: Ctx, look: SkinModule, age: number, u: number): void {
  const hues = look.hues ?? HUES;
  const n = hues.length;
  const hue = hues[(Math.max(1, mood.blows) - 1) % n]!;
  const all = mood.fine && mood.perfects > 0 && mood.perfects % 8 === 0;
  const k = clamp(1 - age / (all ? 1.1 : 0.4), 0, 1);
  if (k <= 0) return;
  const far = out(1 - k);
  additive(c, () => {
    soft(c, 0, 0, u * (110 + 90 * far), hue, k * 0.8);
    rays(c, 0, 0, u * 10, u * (150 + 160 * far), 16, hue, k * 0.9, age * 0.5);
    if (all) hues.forEach((h, i) => rays(c, 0, 0, u * 14, u * (220 + 160 * far), 4, h, k * 0.8, (i * TAU) / (n * 4) + age * 0.35));
  });
  if (all) hues.forEach((h, i) => ring(c, 0, u * 6, u * (30 + i * 24 + 190 * far), u * 7 * k, h, k, 0.55));
  else ring(c, 0, u * 6, u * (30 + 230 * far), u * 12 * k, hue, k, 0.55);
}

/** Over the skin's own burst, about the point of contact; `u` as the burst was given it. */
export function drawLadder(c: Ctx, look: SkinModule, age: number, u: number): void {
  const tier = tierOf(look);
  if (tier === 1 && mood.fine && look.trail) {
    const { kind, bands } = look.trail;
    scatter(0, 0, age, 0.7, 12, u * 400, u * 560, 23, (x, y, k, i) => fleck(c, kind, x, y, u * (7 + hash(i * 1.9) * 6), bands[i % bands.length]!, k, i));
  }
  if (tier === 2) crystals(c, age, u, '#b05cf5');
  if (tier === 3 && age < 0.3) {
    // in its own colour: one gold ring for all of them made them look alike
    const k = 1 - age / 0.3;
    ring(c, 0, u * 8, u * (24 + 130 * out(1 - k)), u * 13 * k, look.trail?.bands[1] ?? '#ffb62e', k, 0.5);
  }
  if (tier === 4) {
    aurora(c, age, u);
    if (mood.fine && look.constellation) constellation(c, look.constellation, age, u);
  }
  if (tier === 5) firstLight(c, look, age, u);
}

export interface Bench {
  /** The rock, and the blow that landed on it. */
  x: number;
  y: number;
  r: number;
  hitX: number;
  hitY: number;
  benchY: number;
  /** The foot of the waiting hammer. */
  footX: number;
  footY: number;
}

/** Under the hammer: what a blow leaves on the bench and in the rock. `shut`: the rock is still whole. */
export function drawLadderBench(c: Ctx, id: string | null, b: Bench, age: number, time: number, shut: boolean, calm: boolean): void {
  const look = id ? skinModule(id) : undefined;
  const tier = look ? tierOf(look) : 0;
  if (!look || tier < 3) return;
  const u = b.r / 100;
  c.save();
  if (tier === 5) {
    // the hammer's place: a black plate with a gold rim
    const w = 25 * u + 8;
    c.translate(b.footX, b.footY);
    c.fillStyle = '#0d0605';
    c.strokeStyle = '#ffc24a';
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse(0, 0, w, w * 0.3, 0, 0, TAU);
    c.fill();
    c.stroke();
    soft(c, 0, 0, w * 0.8, '#ffc24a', 0.24 + (calm ? 0 : 0.08 * Math.sin(time * 2)));
    c.translate(-b.footX, -b.footY);
  }
  if (calm || age >= BENCH_SECONDS) {
    c.restore();
    return;
  }
  const left = 1 - age / BENCH_SECONDS;
  if (tier === 3 && age > 0.12) {
    additive(c, () => {
      for (let i = 0; i < 10; i++) {
        const own = clamp(left * 1.5 - hash(i * 3.7) * 0.5, 0, 1);
        const side = i % 2 ? 1 : -1;
        const x = b.x + side * b.r * (0.62 + hash(i * 5.1) * 0.75);
        const y = b.benchY + (hash(i * 2.3) - 0.35) * b.r * 0.12;
        const glow = own * (0.75 + 0.25 * Math.sin(time * 9 + i * 2));
        soft(c, x, y, b.r * (0.07 + hash(i * 7.9) * 0.06), EMBERS[i % 2]!, glow);
        soft(c, x, y, b.r * 0.028, '#ffffff', glow);
      }
    });
  }
  if (tier === 4) {
    additive(c, () => {
      c.save();
      c.translate(b.x, b.benchY);
      c.scale(1, 0.17);
      soft(c, 0, 0, b.r * 1.9, '#5ce1ff', 0.5 * left);
      c.restore();
      for (let i = 0; i < 9; i++) {
        const x = b.x + (hash(i * 4.3) - 0.5) * b.r * 3;
        const y = b.benchY + (hash(i * 8.1) - 0.4) * b.r * 0.14;
        soft(c, x, y, b.r * 0.045, '#ffffff', left * (0.5 + 0.5 * Math.sin(time * 6 + i * 2.1)));
      }
    });
  }
  if (tier === 5 && shut && age < 0.45) {
    // light runs from the blow through the rock
    const hues = look.hues ?? HUES;
    const hue = hues[(Math.max(1, mood.blows) - 1) % hues.length]!;
    const k = clamp(1.3 - age / 0.35, 0, 1);
    const run = out(age / 0.14);
    c.beginPath();
    c.ellipse(b.x, b.y, b.r * 0.94, b.r * 0.9, 0, 0, TAU);
    c.clip();
    for (let i = 0; i < 6; i++) {
      const a = 0.5 + i * 0.42;
      const far = b.r * (1 + hash(i * 3.3) * 0.7) * run;
      bolt(c, b.hitX, b.hitY, b.hitX - Math.cos(a) * far, b.hitY + Math.sin(a) * far, 11 + i, 2.2 * u + 0.6, i % 2 ? '#ffc24a' : hue, k);
    }
  }
  c.restore();
}
