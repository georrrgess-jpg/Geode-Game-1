/**
 * How a hammer comes to be: bought, found, evolved or forged a step further. It happens in the rendered hammer room.
 * Bought: the gems fly into the stand, the room goes dark, the real hammer rises out of molten light and strikes twice
 * with its own element. Evolved: the old form turns white hot and the new one comes out of it. Forged: the trusty hammer
 * gives it three blows and the new part cools from white to its own colour.
 * One canvas; every glow and particle is painted once into a small sprite and then only blitted.
 */
import { drawHammerPreview } from '../render/hammerRenderer';
import { ROOM } from '../render/hammerSheets';
import { sprite } from '../render/sprites';
import type { HammerVisual } from '../shared/types';
import { clamp01, easeOut } from './art';
import { drawNeedles, drawQuake, drawShafts, drawTaken, kick, taken, warmLight } from './forgeLight';
import { drawParts, drawStand, drawStanding, drawStill, onItsWay, STAND_LOW, standOnItsWay, stillBox } from './hammerStand';

type Ctx = CanvasRenderingContext2D;

type Mote = 'spark' | 'leaf' | 'chip' | 'bolt' | 'ring' | 'shard' | 'clover' | 'star' | 'coin';
/** How the element moves once the hammer is out. */
type Flow = 'rise' | 'fall' | 'orbit';

interface Theme {
  colors: readonly [string, string, string];
  mote: Mote;
  flow: Flow;
}

const THEMES: Record<HammerVisual, Theme> = {
  wood: { colors: ['#E3A45C', '#B8F27A', '#FFE9B0'], mote: 'leaf', flow: 'fall' },
  iron: { colors: ['#8FC3F0', '#FFD98A', '#FFFFFF'], mote: 'spark', flow: 'rise' },
  brass: { colors: ['#FFC54A', '#E8883A', '#FFF0B0'], mote: 'ring', flow: 'rise' },
  gold: { colors: ['#FFD23F', '#FFF3A0', '#FF9A20'], mote: 'coin', flow: 'fall' },
  plasma: { colors: ['#7CF6FF', '#B77BFF', '#FF8BE8'], mote: 'bolt', flow: 'orbit' },
  magnet: { colors: ['#5CCBFF', '#3B82F6', '#FF5468'], mote: 'bolt', flow: 'orbit' },
  guard: { colors: ['#4CF0A0', '#C9FFE0', '#FFE680'], mote: 'ring', flow: 'orbit' },
  fever: { colors: ['#FF7A18', '#FF3A10', '#FFD04A'], mote: 'spark', flow: 'rise' },
  prism: { colors: ['#FF6FB8', '#6FD3FF', '#FFE066'], mote: 'shard', flow: 'orbit' },
  lucky: { colors: ['#5CF09A', '#A878FF', '#FFE066'], mote: 'clover', flow: 'fall' },
  cosmic: { colors: ['#00E5FF', '#9D6BFF', '#FF7AD9'], mote: 'star', flow: 'orbit' },
  drill: { colors: ['#FF9A1A', '#FFD04A', '#C4CEE0'], mote: 'chip', flow: 'fall' },
  ember: { colors: ['#FF4A10', '#FFB02E', '#C2142A'], mote: 'spark', flow: 'rise' },
  starfall: { colors: ['#BFD8FF', '#FFF3B0', '#C9A6FF'], mote: 'star', flow: 'fall' },
};

// ---------- cached sprites ----------
const cache = new Map<string, HTMLCanvasElement>();

function cached(key: string, size: number, paint: (g: Ctx, s: number) => void): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    if (cache.size > 80) cache.clear();
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    if (g) paint(g, size);
    cache.set(key, c);
  }
  return c;
}

const alphaOf = (hex: string, a: number): string =>
  hex + Math.round(a * 255).toString(16).padStart(2, '0');

const glowSprite = (color: string): HTMLCanvasElement =>
  cached(`glow ${color}`, 128, (g, s) => {
    const r = s / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, alphaOf(color, 1));
    grad.addColorStop(0.4, alphaOf(color, 0.45));
    grad.addColorStop(1, alphaOf(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });

const moteSprite = (kind: Mote, color: string): HTMLCanvasElement =>
  cached(`${kind} ${color}`, 64, (g) => {
    g.drawImage(glowSprite(color), 0, 0, 64, 64);
    g.translate(32, 32);
    g.fillStyle = color;
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const path = (pts: number[]): void => {
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
      g.closePath();
    };
    const disc = (x: number, y: number, r: number): void => {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    if (kind === 'spark') {
      disc(0, 0, 8);
      g.fillStyle = '#FFFFFF';
      disc(0, 0, 4);
    } else if (kind === 'leaf') {
      g.beginPath();
      g.moveTo(-18, 0);
      g.quadraticCurveTo(0, -15, 18, 0);
      g.quadraticCurveTo(0, 15, -18, 0);
      g.fill();
    } else if (kind === 'chip') {
      path([-14, -6, 2, -16, 16, -2, 6, 14, -10, 11]);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.65)';
      path([-14, -6, 2, -16, 1, 0]);
      g.fill();
    } else if (kind === 'bolt') {
      path([4, -22, -11, 3, -1, 3, -5, 22, 12, -5, 2, -5]);
      g.fill();
    } else if (kind === 'ring') {
      g.lineWidth = 4;
      g.beginPath();
      for (let i = 0; i < 6; i++) g.lineTo(Math.cos((i * Math.PI) / 3) * 15, Math.sin((i * Math.PI) / 3) * 15);
      g.closePath();
      g.stroke();
    } else if (kind === 'shard') {
      path([0, -22, 9, 0, 0, 22, -9, 0]);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      path([0, -22, -9, 0, 0, -2]);
      g.fill();
    } else if (kind === 'clover') {
      for (let i = 0; i < 4; i++) disc(Math.cos((i * Math.PI) / 2) * 8, Math.sin((i * Math.PI) / 2) * 8, 8);
    } else if (kind === 'star') {
      g.beginPath();
      g.moveTo(0, -24);
      for (let i = 1; i <= 4; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 2;
        g.quadraticCurveTo(0, 0, Math.cos(a) * 24, Math.sin(a) * 24);
      }
      g.fill();
    } else {
      disc(0, 0, 14);
      g.fillStyle = '#FFF6C0';
      disc(0, 0, 9);
      g.fillStyle = color;
      disc(0, 0, 4);
    }
  });

/** The hammer's own outline as hot metal, `color` at the head. */
function silhouette(visual: HammerVisual, color: string): HTMLCanvasElement | null {
  const img = sprite(`hammer/${visual}`);
  if (!img) return null;
  return cached(`sil ${visual} ${color}`, img.naturalWidth, (g) => {
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    const heat = g.createLinearGradient(0, 0, 0, img.naturalHeight);
    heat.addColorStop(0.1, color);
    heat.addColorStop(0.9, '#FFB648');
    g.fillStyle = heat;
    g.fillRect(0, 0, img.naturalWidth, img.naturalHeight);
  });
}

/** The part a step has added, as hot metal that melts into the rest above and below. `from` and `to`: the heights in the picture. */
function hotPart(visual: HammerVisual, step: number, from: number, to: number): HTMLCanvasElement | null {
  const hot = silhouette(visual, '#FFF3CC');
  if (!hot) return null;
  return cached(`part ${visual} ${step}`, hot.width, (g) => {
    g.drawImage(hot, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    const soft = g.createLinearGradient(0, from * hot.height, 0, to * hot.height);
    for (const [at, alpha] of [[0, 0], [0.12, 0.25], [0.34, 1], [0.66, 1], [0.88, 0.25], [1, 0]] as const) soft.addColorStop(at, `rgba(0,0,0,${alpha})`);
    g.fillStyle = soft;
    g.fillRect(0, 0, hot.width, hot.height);
  });
}

function blit(ctx: Ctx, img: HTMLCanvasElement, x: number, y: number, size: number, alpha: number, rot = 0): void {
  if (alpha <= 0.01 || size <= 0.5) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

/** A repeatable pseudo-random number in 0..1. */
const noise = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** A shower of sparks from a blow at (x, y), `age` seconds ago. */
function sparks(ctx: Ctx, x: number, y: number, R: number, age: number, seed: number, n: number): void {
  if (age < 0 || age > 0.6) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.02 + noise(seed + i) * 0.96);
    const v = R * (2 + noise(seed + i + 50) * 4.5);
    const at = (t: number): [number, number] => [x + Math.cos(a) * v * t, y + Math.sin(a) * v * t * 0.8 + R * 7 * t * t];
    const [x1, y1] = at(age);
    const [x0, y0] = at(Math.max(0, age - 0.045));
    ctx.strokeStyle = i % 4 === 0 ? '#FFFFFF' : i % 2 ? '#FFD45A' : '#FF8A1E';
    ctx.globalAlpha = clamp01((0.6 - age) / 0.35);
    ctx.lineWidth = i % 4 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}

/** How long each kind takes, and when what happens (seconds). */
const FLY = 0.4;
interface Beats {
  /** The hammer begins to change, and is itself again. */
  rise: number;
  out: number;
  blows: readonly number[];
  /** The words and the way out may come. */
  tell: number;
  done: number;
}
const MADE: Beats = { rise: 0.4, out: 1.1, blows: [1.42, 1.78], tell: 1.92, done: 2.4 };
const STEPPED: Beats = { rise: 0.95, out: 1.55, blows: [0.3, 0.62, 0.95], tell: 1.12, done: 1.6 };
/** A blow: lifted this long, and down in this. */
const LIFT = 0.19;
const FALL = 0.09;

export interface ForgeOptions {
  visual: HammerVisual;
  /** An evolving hammer: the form it leaves behind. */
  from?: HammerVisual;
  /** A forge step: which one, and the hammer that gives the blows. */
  step?: number;
  tool?: HammerVisual;
  /** Paid for with gems: they fly in from the purse. */
  gems?: boolean;
  /** The forge steps it already has. */
  has?: number;
  calm: boolean;
  /** Where the hammer stands: centre and half width of the stage. */
  locate(): { x: number; y: number; r: number };
  /** `build`, `reveal` and `strike`, at the moment each is seen. */
  cue(name: 'build' | 'reveal' | 'strike', skipped: boolean): void;
  /** The words may come (or it was skipped). */
  revealed(): void;
}

export interface Forge {
  paint(ctx: Ctx, time: number, w: number, h: number, age: number): void;
  skip(): void;
  readonly done: boolean;
}

/** Where the rug lies in the picture of the room, as a share of its height. */
const RUG = 0.71;
/** Where each forge step sits, as shares of the frame's height above the foot: from, to. */
const PART_AT: ReadonlyArray<readonly [number, number]> = [[0.36, 0.5], [0.02, 0.34], [0.5, 0.88]];

export function createForge(o: ForgeOptions): Forge {
  const theme = THEMES[o.visual];
  const [c1, c2, c3] = theme.colors;
  const stepped = o.step !== undefined;
  const beat = stepped ? STEPPED : MADE;
  const has = o.step ?? o.has ?? 0;
  let offset = o.calm ? beat.done : 0;
  let skipped = o.calm;
  let done = false;
  const fired = new Set<string>();
  const fire = (name: 'build' | 'reveal'): void => {
    if (fired.has(name)) return;
    fired.add(name);
    o.cue(name, skipped);
  };
  let age = 0;
  let struck = 0;
  // made before the show begins, not in the middle of it
  for (const v of [o.visual, o.from]) if (v) silhouette(v, '#FFF3CC');
  for (const c of [...theme.colors, '#FF8A1E', '#FFE9B0', '#FFB02E', '#FFF4D0']) glowSprite(c);
  for (const c of theme.colors) moteSprite(theme.mote, c);
  warmLight(c1, '#FFB02E');

  const paint = (ctx: Ctx, time: number, w: number, h: number, real: number): void => {
    age = real;
    const t = real + offset;
    const { x: cx, y: cy, r: R } = o.locate();
    if (!(R > 0)) return;
    if (!skipped) {
      fire('build');
      while (struck < beat.blows.length && t >= beat.blows[struck]!) {
        struck++;
        o.cue('strike', false);
      }
    }
    // a forge step is told while the new part still glows
    if (t >= (stepped ? beat.tell : beat.out - 0.05)) fire('reveal');
    if (t >= beat.tell && !done) {
      done = true;
      o.revealed();
    }

    const floor = cy + R * 0.98;
    const tall = (R * 1.98) / (0.88 + STAND_LOW);
    const notch = floor - tall * STAND_LOW;
    const mid = notch - tall * 0.62;
    let blowAge = -1;
    let blowAt = 0;
    beat.blows.forEach((b, i) => {
      if (t >= b) {
        blowAge = t - b;
        blowAt = i;
      }
    });
    const calm = o.calm;
    const hot = clamp01((t - beat.rise) / (beat.out - beat.rise));

    // ---- everything shakes a little with a blow
    const jolt = !calm && blowAge >= 0 && blowAge < 0.3 ? (1 - blowAge / 0.3) * (stepped ? 5 : 8) : 0;
    ctx.save();
    if (jolt) ctx.translate(Math.sin(t * 97) * jolt, Math.cos(t * 83) * jolt * 0.7);
    if (!calm && blowAge >= 0) {
      const push = kick(blowAge, stepped ? 0.022 + blowAt * 0.012 : 0.035 + blowAt * 0.02);
      ctx.translate(cx, notch);
      ctx.scale(push, push);
      ctx.translate(-cx, -notch);
    }
    // after the last blow the hand closes on it
    const since = t - beat.blows[beat.blows.length - 1]! - (stepped ? 0.35 : 0.2);
    const held = calm ? 1 : taken(since);

    // ---- the room, and the dark that lets the metal glow
    const room = sprite(ROOM.room);
    if (room) {
      const lie = floor - tall * STAND_LOW * 0.42;
      const k = Math.max((w + 24) / room.naturalWidth, (lie + 12) / (room.naturalHeight * RUG), (h - lie + 12) / (room.naturalHeight * (1 - RUG)));
      ctx.drawImage(room, cx - (room.naturalWidth * k) / 2, lie - room.naturalHeight * k * RUG, room.naturalWidth * k, room.naturalHeight * k);
    }
    const dusk = calm ? 0.45 : 0.3 + 0.35 * clamp01(t / FLY) - 0.2 * clamp01((t - beat.tell) / 0.5);
    ctx.globalAlpha = dusk;
    ctx.fillStyle = '#140602';
    ctx.fillRect(-20, -20, w + 40, h + 40);
    ctx.globalAlpha = 1;

    // ---- light behind the hammer: molten first, then its own colour
    ctx.globalCompositeOperation = 'lighter';
    const own = stepped ? 0.55 : clamp01((t - beat.out) / 0.3);
    const flare = blowAge >= 0 ? Math.max(0, 1 - blowAge / 0.35) : 0;
    blit(ctx, glowSprite('#FF8A1E'), cx, mid, tall * 1.7, (1 - own) * clamp01(t / FLY) * 0.6);
    blit(ctx, glowSprite(c1), cx, mid, tall * (1.6 + flare * 0.25), own * (0.42 + flare * 0.25));
    ctx.globalCompositeOperation = 'source-over';
    if (!stepped || held > 0) {
      const burst = calm ? 0.4 : (stepped ? 0 : clamp01((t - beat.out + 0.1) / 0.16)) * (0.55 + flare * 0.35 + 0.25 * Math.exp(-Math.max(0, t - beat.out) * 3));
      drawShafts(ctx, cx, mid, tall * (1.9 + 0.2 * held), calm ? 0 : t, c1, stepped ? 0.5 * clamp01(held) : burst);
    }

    // ---- the stand, giving under a blow
    const ring = !calm && blowAge > 0 && blowAge < 0.4 ? Math.exp(-blowAge * 12) * Math.sin(blowAge * 56) : 0;
    ctx.save();
    ctx.translate(cx, floor);
    ctx.scale(1 + ring * 0.015, 1 - ring * 0.035);
    if (!standOnItsWay()) drawStand(ctx, 0, notch - floor, tall);
    ctx.restore();

    // ---- the gems go in
    if (o.gems && !calm && t < FLY + 0.12) {
      const gem = sprite('icon/gem');
      for (let i = 0; gem && i < 9; i++) {
        const p = clamp01((t - i * 0.022) / (FLY - 0.1));
        if (p <= 0 || p >= 1) continue;
        const e = p * p * (3 - 2 * p);
        const x = w * 0.8 + (cx - w * 0.8) * e + Math.sin(p * Math.PI) * (noise(i) - 0.5) * 150;
        const y = 30 + (notch - 30) * p * p + Math.sin(p * Math.PI) * -60 * noise(i + 9);
        const s = 34 * (1 - p * 0.45);
        ctx.drawImage(gem, x - s / 2, y - s / 2, s, s);
      }
    }

    // ---- molten light in the notch
    const melt = stepped || calm ? 0 : clamp01((t - 0.18) / 0.3) * (1 - clamp01((t - beat.out) / 0.35));
    const pool = (alpha: number, k: number): void => {
      ctx.save();
      ctx.translate(cx, notch);
      ctx.scale(1, 0.3);
      blit(ctx, glowSprite('#FF8A1E'), 0, 0, tall * 0.62 * k, alpha);
      blit(ctx, glowSprite('#FFE9B0'), 0, 0, tall * 0.34 * k, alpha);
      ctx.restore();
    };
    if (melt > 0) {
      ctx.globalCompositeOperation = 'lighter';
      pool(melt, 1 + Math.sin(t * 23) * 0.06);
      // a column of it, as wide as the haft
      ctx.globalAlpha = melt * 0.5;
      ctx.drawImage(glowSprite('#FFB02E'), cx - tall * 0.16, notch - tall * 0.95 * hot, tall * 0.32, tall * 1.05 * hot);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // ---- the hammer
    const white = (visual: HammerVisual, alpha: number, y = 0): void => {
      const img = silhouette(visual, '#FFF3CC');
      if (!img || alpha <= 0.01) return;
      const { size, foot } = stillBox(visual, tall);
      ctx.globalAlpha = Math.min(0.9, alpha); // its details stay to be guessed at
      ctx.drawImage(img, -size / 2, y - size * foot, size, size);
      ctx.globalAlpha = 1;
    };
    const stand = (visual: HammerVisual, degrees: number, steps: number): void => {
      // (the drawn one while its picture is not here)
      if (!drawStanding(ctx, visual, 0, 0, tall, degrees, steps) && !onItsWay(visual)) drawHammerPreview(ctx, visual, 0, -tall * 0.5, tall * 0.8, 0);
    };
    // two strikes of its own: lifted off the stand, and down
    let lift = 0;
    let lean = 0;
    if (!stepped && !calm) {
      for (const b of beat.blows) {
        const up = clamp01((t - (b - FALL - LIFT)) / LIFT);
        const down = clamp01((t - (b - FALL)) / FALL);
        if (up > 0 && down < 1) {
          lift = easeOut(up) * (1 - down * down) * tall * 0.16;
          lean = easeOut(up) * (1 - down) * -0.09;
        }
      }
    }
    const settle = clamp01((t - beat.done) / 0.6);
    const sway = calm ? 0 : Math.sin((t - beat.done) * 1.257) * (has > 0 ? 2 : 6) * settle;
    ctx.save();
    // held up it floats a hand's breadth over the stand, and breathes
    const breath = calm ? 0 : Math.sin((t - beat.done) * 1.9) * settle * 0.006;
    ctx.translate(cx, notch - lift - tall * (0.035 * held + breath));
    ctx.rotate(lean + ring * 0.02);
    ctx.scale((1 + ring * 0.03) * (1 + 0.05 * held), (1 - ring * 0.06) * (1 + 0.05 * held));
    if (stepped) {
      stand(o.visual, sway, t < beat.rise ? has - 1 : has);
      // the new part: white from the last blow, then its own colour
      const cool = t < beat.rise ? 0 : 1 - clamp01((t - beat.rise) / (beat.out - beat.rise));
      if (cool > 0 && !calm) {
        const [low, high] = PART_AT[has - 1] ?? PART_AT[0]!;
        const { size, foot } = stillBox(o.visual, tall);
        // (a little beyond the part on both sides, where it fades)
        const part = hotPart(o.visual, has, foot - (tall * (high + 0.08)) / size, foot - (tall * (low - 0.08)) / size);
        if (part) {
          ctx.globalAlpha = Math.min(0.9, cool * 0.95);
          ctx.drawImage(part, -size / 2, -size * foot, size, size);
          ctx.globalAlpha = 1;
        }
        ctx.globalCompositeOperation = 'lighter';
        blit(ctx, glowSprite('#FFB02E'), 0, (-tall * (low + high)) / 2, tall * (0.5 + (high - low)), cool * 0.9);
        ctx.globalAlpha = cool * 0.8;
        drawParts(ctx, o.visual, 0, 0, tall, has, has - 1);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    } else if (o.from && t < beat.out && !calm) {
      // the old form heats through from the foot up
      const swell = 1 + hot * hot * 0.06;
      ctx.scale(swell, swell);
      ctx.translate(Math.sin(t * 61) * hot * hot * 3, 0);
      if (!drawStill(ctx, o.from, 0, 0, tall) && !onItsWay(o.from)) drawHammerPreview(ctx, o.from, 0, -tall * 0.5, tall * 0.8, 0);
      white(o.from, clamp01(hot * 1.25));
    } else if (t >= beat.rise || calm) {
      const k = calm || o.from ? 1 : easeOut(hot);
      const sink = (1 - k) * tall * 0.9;
      if (k < 1) {
        // only what has come out of the light is there
        ctx.beginPath();
        ctx.rect(-tall, -tall * 1.4, tall * 2, tall * 1.4);
        ctx.clip();
      }
      const whirl = calm ? 0 : o.from ? 30 * Math.exp(-(t - beat.out) * 5) * Math.cos((t - beat.out) * 9) : -30 * (1 - k);
      if (calm) ctx.globalAlpha = clamp01(real / 0.3);
      ctx.translate(0, sink);
      stand(o.visual, whirl + sway, has);
      ctx.globalAlpha = 1;
      // white hot as it leaves the light, itself when it is out
      if (!calm) white(o.visual, o.from ? 1 - clamp01((t - beat.out) / 0.3) : 1 - clamp01((hot - 0.35) / 0.6));
    }
    ctx.restore();
    if (melt > 0) {
      ctx.globalCompositeOperation = 'lighter';
      pool(melt * 0.8, 0.8);
      for (let i = 0; i < 20; i++) {
        const p = (t * (0.9 + noise(i + 120)) + noise(i + 121)) % 1;
        blit(ctx, moteSprite('spark', i % 2 ? '#FFB02E' : '#FF5A10'), cx + (noise(i + 122) - 0.5) * tall * (0.2 + p * 0.8), notch - p * tall * 0.9, tall * 0.045, Math.sin(p * Math.PI) * melt);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // ---- the trusty hammer gives the blows
    if (stepped && !calm && o.tool && t < beat.blows[2]! + 0.3) {
      const at = -tall * (((PART_AT[has - 1] ?? PART_AT[0]!)[0] + (PART_AT[has - 1] ?? PART_AT[0]!)[1]) / 2);
      let turn = 0.55;
      for (const b of beat.blows) {
        const up = clamp01((t - (b - FALL - LIFT)) / LIFT);
        const down = clamp01((t - (b - FALL)) / FALL);
        if (up > 0 && t < b + 0.06) turn = 0.55 + easeOut(up) * 0.15 - down * down * 0.75;
        else if (t >= b + 0.06 && t < b + 0.2) turn = -0.05 + easeOut((t - b - 0.06) / 0.14) * 0.6;
      }
      const gone = clamp01((t - beat.blows[2]! - 0.12) / 0.18);
      ctx.save();
      ctx.globalAlpha = clamp01(t / 0.12) * (1 - gone);
      // it swings about its grip, low on the right, and its face meets the new part
      const long = tall * 0.5;
      ctx.translate(cx + tall * 0.32, notch + at + long * 0.58);
      ctx.rotate(turn - 0.42);
      // (it does not turn: its sheet would be 12 MB for a second)
      drawStill(ctx, o.tool, 0, 0, long);
      ctx.restore();
    }

    if (!calm) drawTaken(ctx, cx, notch - tall * 0.1, mid - tall * 0.02, tall * 0.8, since, c1);

    // ---- each blow: a ring, sparks, and its element thrown out
    if (blowAge >= 0 && blowAge < 0.7 && !calm) {
      const part = PART_AT[has - 1] ?? PART_AT[0]!;
      const hy = stepped ? notch - tall * ((part[0] + part[1]) / 2) : notch;
      drawQuake(ctx, cx, floor - tall * 0.02, tall, blowAge, blowAt * 17);
      drawNeedles(ctx, cx, hy, tall * (0.62 + blowAt * 0.14), blowAge, stepped ? '#FFB02E' : c1, blowAt * 0.9);
      ctx.globalCompositeOperation = 'lighter';
      sparks(ctx, cx, hy, tall * (0.36 + blowAt * 0.05), blowAge, blowAt * 101 + 7, 28 + blowAt * 14);
      blit(ctx, glowSprite('#FFF4D0'), cx, hy, tall * 0.5 * (1 + blowAge), 0.55 * (1 - blowAge / 0.18));
      if (!stepped) {
        for (let i = 0; i < 22 + blowAt * 12; i++) {
          const a = noise(i + 40 + blowAt * 50) * Math.PI * 2;
          const d = (0.05 + easeOut(blowAge / 0.7)) * tall * (0.35 + noise(i + 41) * (0.5 + blowAt * 0.2));
          blit(ctx, moteSprite(theme.mote, theme.colors[i % 3]!), cx + Math.cos(a) * d, (mid + notch) / 2 + Math.sin(a) * d * 0.8 + blowAge * blowAge * 60, tall * 0.1 * (1.3 - blowAge), clamp01(blowAge / 0.09) * (1 - blowAge / 0.7), a + blowAge * 5);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 2; i++) {
        const p = (blowAge - i * 0.07) / 0.45;
        if (p <= 0 || p >= 1) continue;
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = i ? c2 : '#FFF4D0';
        ctx.lineWidth = 6 * (1 - p) + 0.5;
        ctx.beginPath();
        ctx.ellipse(cx, hy, tall * (0.12 + easeOut(p) * 0.62), tall * (0.03 + easeOut(p) * 0.16), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ---- afterwards a little of its element stays in the air
    if (t > beat.tell && !calm) {
      const fade = clamp01((t - beat.tell) / 0.6);
      for (let i = 0; i < 10; i++) {
        const p = (time * (0.09 + noise(i + 90) * 0.08) + noise(i + 91)) % 1;
        const orbit = theme.flow === 'orbit';
        const a = time * (0.4 + (i % 3) * 0.14) + i * 2.4;
        const x = orbit ? cx + Math.cos(a) * tall * (0.42 + noise(i) * 0.12) : cx + (noise(i + 92) - 0.5) * tall * 1.1 + Math.sin(time + i) * 8;
        const y = orbit ? mid + Math.sin(a) * tall * (0.18 + noise(i + 1) * 0.14) : mid + ((theme.flow === 'rise' ? 1 - p : p) - 0.5) * tall * 0.9;
        blit(ctx, moteSprite(theme.mote, i % 4 ? theme.colors[i % 3]! : c3), x, y, tall * (0.04 + noise(i + 93) * 0.035), fade * (orbit ? 0.8 : Math.sin(p * Math.PI)), time + i);
      }
    }
    ctx.restore();

    // ---- a breath of light as it is born: a third at most
    const born = calm || skipped || stepped ? 0 : 0.16 * (t < beat.out ? clamp01((t - beat.out + 0.12) / 0.12) : 1 - clamp01((t - beat.out) / 0.35));
    if (born > 0.01) {
      ctx.globalAlpha = born;
      ctx.fillStyle = '#FFF3D6';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  };

  return {
    paint,
    skip() {
      if (done) return;
      skipped = true;
      offset = Math.max(offset, beat.done - age);
    },
    get done() {
      return done;
    },
  };
}
