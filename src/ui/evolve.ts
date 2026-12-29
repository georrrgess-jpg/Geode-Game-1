/**
 * The mallet becomes the Iron Pick, and so on: the forge scene of every tenth Power level, in the rendered hammer
 * room. The old hammer stands on its stand and grows hot; three blows fall on it (each tap is one, or they fall by
 * themselves within 2.2 s); steam covers the stand, and in it stands the new hammer, which turns once.
 * Same shape as forge.ts, so celebrate.ts can use either.
 */
import { dressMallet, RUNE_AT } from '../render/hammerDesigns';
import { drawHammerPreview } from '../render/hammerRenderer';
import { FOOT, ROOM } from '../render/hammerSheets';
import { sprite } from '../render/sprites';
import type { HammerVisual } from '../shared/types';
import { clamp01, easeOut, easeOutBack } from './art';
import type { Forge, ForgeOptions } from './forge';
import { drawNeedles, drawQuake, drawShafts, drawTaken, kick, taken, warmLight } from './forgeLight';
import { drawStand, drawStanding, onItsWay, STAND_LOW, standOnItsWay } from './hammerStand';

type Ctx = CanvasRenderingContext2D;

export interface Evolve extends Forge {
  /** The player struck. */
  blow(): void;
}

const BLOWS = 3;
/** Left alone, the blows fall at these times. */
const AUTO = [0.62, 1.12, 1.62] as const;
/** From the last blow until the steam covers everything, until the new one can be seen, and until it has turned. */
const STEAM = 0.26;
const CLEAR = 0.6;
const TURNED = 1.5;
/** The middle of the head above the foot, in frames. */
const HEAD_UP = FOOT - 54 / 160;
/** Where the top of each old hammer is in its still, as a share of its height: there the blows land. */
const CROWN: Partial<Record<HammerVisual, number>> = { wood: 0.116, iron: 0.141, brass: 0.096, gold: 0.054 };
/** Where the rug lies in the picture of the room. */
const RUG = 0.71;

const pictures = new Map<string, HTMLCanvasElement>();
function made(key: string, size: number, paint: (g: Ctx, s: number) => void): HTMLCanvasElement {
  let c = pictures.get(key);
  if (!c) {
    if (pictures.size > 24) pictures.clear();
    c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    if (g) paint(g, size);
    pictures.set(key, c);
  }
  return c;
}
const light = (color: string): HTMLCanvasElement => made(`light ${color}`, 128, (g) => {
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `${color}ff`);
  grad.addColorStop(0.4, `${color}70`);
  grad.addColorStop(1, `${color}00`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
});
/** One billow of steam: many soft balls, lit from the upper left. */
const billow = (i: number): HTMLCanvasElement => made(`steam ${i}`, 192, (g) => {
  for (let k = 0; k < 26; k++) {
    const a = noise(i * 40 + k) * Math.PI * 2;
    const d = noise(i * 40 + k + 90) ** 0.7 * 52;
    const x = 96 + Math.cos(a) * d;
    const y = 96 + Math.sin(a) * d * 0.8;
    const r = 24 + noise(k + i * 7) * 22;
    const grad = g.createRadialGradient(x - r * 0.25, y - r * 0.3, 0, x, y, r);
    const warm = k % 3 ? '255,244,226' : '226,202,184';
    grad.addColorStop(0, `rgba(${warm},0.34)`);
    grad.addColorStop(1, `rgba(${warm},0)`);
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
});
const noise = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** The still as it glows: `deep` and `add` lie over it at no more than HOT, so its grooves and stones stay readable. */
const HOT = 0.6;
function hot(visual: HammerVisual, deep: string, add: string): HTMLCanvasElement | null {
  const img = sprite(`hammer/${visual}`);
  if (!img) return null;
  return made(`hot ${visual} ${deep}`, img.naturalWidth, (g, s) => {
    g.drawImage(img, 0, 0, s, s);
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = HOT;
    g.fillStyle = deep;
    g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = add;
    g.fillRect(0, 0, s, s);
    g.globalCompositeOperation = 'destination-in';
    g.globalAlpha = 1;
    g.drawImage(img, 0, 0, s, s);
  });
}
/** The outline of the still in one colour: the flash in which the new one comes. */
function flash(visual: HammerVisual, color: string): HTMLCanvasElement | null {
  const img = sprite(`hammer/${visual}`);
  if (!img) return null;
  return made(`flash ${visual} ${color}`, img.naturalWidth, (g, s) => {
    g.drawImage(img, 0, 0, s, s);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, s, s);
  });
}

function put(ctx: Ctx, img: CanvasImageSource, x: number, y: number, w: number, h: number, alpha: number, turn = 0): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.translate(x, y);
  if (turn) ctx.rotate(turn);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function sparks(ctx: Ctx, x: number, y: number, reach: number, age: number, seed: number, n: number): void {
  if (age < 0 || age > 0.6) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.04 + noise(seed + i) * 0.92);
    const v = reach * (1.5 + noise(seed + i + 50) * 3.4);
    const px = (t: number): number => x + Math.cos(a) * v * t;
    const py = (t: number): number => y + Math.sin(a) * v * t * 0.85 + reach * 5.4 * t * t;
    const from = Math.max(0, age - 0.045);
    ctx.strokeStyle = i % 4 === 0 ? '#FFFFFF' : i % 2 ? '#FFD45A' : '#FF8A1E';
    ctx.globalAlpha = clamp01((0.6 - age) / 0.35);
    ctx.lineWidth = i % 4 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(px(from), py(from));
    ctx.lineTo(px(age), py(age));
    ctx.stroke();
  }
  ctx.restore();
}

export function createEvolve(o: ForgeOptions & { from: HammerVisual; accent: string }): Evolve {
  /** When each blow landed. */
  const hits: number[] = [];
  let now = 0;
  let due = 0;
  let calm = o.calm;
  let built = false;
  let shown = false;
  let done = false;
  warmLight(o.accent, '#FF9A2E');

  const land = (at: number): void => {
    hits.push(at);
    o.cue('strike', false);
  };
  const finish = (): void => {
    if (done) return;
    done = true;
    o.revealed();
  };

  const paint = (ctx: Ctx, time: number, w: number, h: number, age: number): void => {
    now = age;
    const { x: cx, y: cy, r } = o.locate();
    if (!(r > 0)) return;
    if (calm && !shown) {
      shown = true;
      o.cue('reveal', true);
      finish();
    }
    if (!built && !calm) {
      built = true;
      o.cue('build', false);
    }
    // the next blow: asked for by a tap, or by the clock. Two never fall into one another
    if (!calm && hits.length < BLOWS) {
      const last = hits[hits.length - 1] ?? -1;
      if ((due > hits.length || age >= AUTO[hits.length]!) && age - last > 0.16 && age > 0.12) land(age);
    }
    const u = calm ? 99 : hits.length < BLOWS ? -1 : age - hits[BLOWS - 1]!;
    const out = u >= STEAM;
    if (out && !shown) {
      shown = true;
      o.cue('reveal', false);
    }
    if (u >= TURNED) finish();

    const tall = Math.min((r * 2.05) / (0.9 + STAND_LOW), h * 0.62);
    const floor = cy + r * 0.98;
    const notch = floor - tall * STAND_LOW * 0.92;
    const head = notch - tall * HEAD_UP;
    const crown = notch - tall * (FOOT - (CROWN[o.from] ?? 0.08) - 0.012);
    const blowAge = hits.length ? age - hits[hits.length - 1]! : 9;
    const heat = out ? 0 : Math.min(1, age * 0.34 + hits.length * 0.26);

    ctx.save();
    const jolt = !calm && blowAge < 0.22 ? (1 - blowAge / 0.22) * (3 + hits.length * 1.6) : 0;
    ctx.translate(Math.sin(age * 97) * jolt, Math.cos(age * 83) * jolt);
    if (!calm && hits.length) {
      // each blow is heavier than the last
      const push = kick(blowAge, 0.02 + hits.length * 0.014);
      ctx.translate(cx, crown);
      ctx.scale(push, push);
      ctx.translate(-cx, -crown);
    }
    const since = u - TURNED;
    const held = calm ? 1 : taken(since);

    // ---- the room, a little darker while the metal is hot
    const room = sprite(ROOM.room);
    if (room) {
      const foot = floor - tall * STAND_LOW * 0.12;
      const k = Math.max((2 * Math.max(cx, w - cx) + 24) / room.naturalWidth, foot / (room.naturalHeight * RUG), (h - foot + 12) / (room.naturalHeight * (1 - RUG)));
      ctx.drawImage(room, cx - (room.naturalWidth * k) / 2, foot - room.naturalHeight * k * RUG, room.naturalWidth * k, room.naturalHeight * k);
    }
    ctx.fillStyle = `rgba(28,10,4,${(0.18 + 0.34 * heat).toFixed(3)})`;
    ctx.fillRect(-20, -20, w + 40, h + 40);
    ctx.globalCompositeOperation = 'lighter';
    const lamp = sprite(ROOM.lamp);
    if (lamp) put(ctx, lamp, cx, head + tall * 0.12, tall * 1.7, tall * 1.7, 0.95 - heat * 0.5);
    if (out) {
      const born = clamp01((u - STEAM) / 0.5);
      put(ctx, light(o.accent), cx, head, tall * 1.9 * born, tall * 1.9 * born, 0.42 + 0.4 * (1 - clamp01((u - STEAM) / 1.4)));
    } else put(ctx, light('#FF6A10'), cx, head, tall * (1.1 + heat * 0.7), tall * (1.1 + heat * 0.7), heat * 0.75);
    ctx.globalCompositeOperation = 'source-over';
    if (out) drawShafts(ctx, cx, head, tall * (1.95 + 0.2 * held), calm ? 0 : age, o.accent, calm ? 0.4 : clamp01((u - STEAM) / 0.25) * (0.5 + 0.4 * Math.exp(-(u - STEAM) * 2.4)));
    if (!standOnItsWay()) drawStand(ctx, cx, notch, tall);

    if (!out) {
      // ---- the old one: hotter with every blow, and pressed down by it
      const squash = calm ? 0 : Math.exp(-blowAge * 13) * Math.cos(blowAge * 36) * (0.07 + hits.length * 0.018);
      ctx.save();
      ctx.translate(cx, notch);
      ctx.scale(1 + squash, 1 - squash);
      ctx.translate(Math.sin(age * 61) * heat * 1.3, 0);
      if (!drawStanding(ctx, o.from, 0, 0, tall) && !onItsWay(o.from)) drawHammerPreview(ctx, o.from, 0, -tall * 0.5, tall * 0.8, 0);
      // red heat first, then yellow heat
      const red = hot(o.from, '#FF5A1E', '#7A1E00');
      const yellow = hot(o.from, '#FFB43C', '#C06A10');
      const y = tall * (0.5 - FOOT);
      if (red) put(ctx, red, 0, y, tall, tall, clamp01(heat * 1.7) * (0.94 + 0.06 * Math.sin(age * 17)));
      if (yellow) put(ctx, yellow, 0, y, tall, tall, clamp01((heat - 0.5) * 2) * (0.9 + 0.1 * Math.sin(age * 13)));
      if (o.from === 'wood' && heat < 0.9) {
        // the mallet wears what early Power gave it, to the last
        ctx.save();
        ctx.globalAlpha = 1 - heat / 0.9;
        ctx.translate(0, -tall * HEAD_UP);
        ctx.scale(tall / 160, tall / 160);
        dressMallet(ctx, time, RUNE_AT);
        ctx.restore();
      }
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      // ---- the smith's hammer: up while it waits, down in a tenth of a second
      const next = hits.length < BLOWS ? AUTO[hits.length]! : 99;
      const before = due > hits.length ? 0 : next - age;
      const down = blowAge < 0.09 ? 1 : blowAge < 0.3 ? 1 - easeOut((blowAge - 0.09) / 0.21) : before < 0.11 ? 1 - (before / 0.11) ** 2 : 0;
      const size = tall * 0.92;
      const come = easeOutBack(clamp01(age / 0.35));
      const away = hits.length === BLOWS ? clamp01((blowAge - 0.1) / 0.16) : 0;
      ctx.save();
      ctx.globalAlpha = 1 - away;
      ctx.translate(cx + (1 - come) * r * 1.4 + (1 - down) * tall * 0.2, crown - (1 - down) * tall * 0.24 - away * tall * 0.3);
      ctx.rotate((1 - down) * 0.62);
      // the middle of its face is at (90, 210) of 420 (art/hammer_smith.py)
      const sledge = sprite(ROOM.sledge);
      if (sledge) ctx.drawImage(sledge, -(90 / 420) * size, -0.5 * size, size, size);
      ctx.restore();
    } else {
      // ---- the new one, in the steam: it settles, then turns once and comes to rest
      const k = calm ? 1 : easeOutBack(clamp01((u - STEAM) / 0.34));
      const turn = calm ? 1 : clamp01((u - STEAM - 0.22) / (TURNED - STEAM - 0.22));
      const swing = turn < 1 ? Math.sin(turn * Math.PI * 2) * 34 * (1 - turn * 0.25) : Math.sin((time * 1.1) % (Math.PI * 2)) * (calm ? 0 : 7) * clamp01(u - TURNED);
      ctx.save();
      ctx.translate(cx, notch - tall * (0.035 * held + (calm ? 0 : Math.sin(time * 1.9) * 0.006 * clamp01(since))));
      const size = (0.86 + 0.14 * k) * (1 + 0.05 * held);
      ctx.scale(size, size);
      if (!drawStanding(ctx, o.visual, 0, 0, tall, swing) && !onItsWay(o.visual)) drawHammerPreview(ctx, o.visual, 0, -tall * 0.5, tall * 0.8, 0);
      const white = flash(o.visual, '#FFF4DC');
      ctx.globalCompositeOperation = 'lighter';
      if (white) put(ctx, white, 0, tall * (0.5 - FOOT), tall, tall, 0.8 * (1 - clamp01((u - STEAM) / 0.3)));
      ctx.restore();
      if (!calm) drawTaken(ctx, cx, notch - tall * 0.1, head, tall * 0.8, since, o.accent);
      // a glint that runs over the head as the turn ends
      const g = clamp01((u - TURNED + 0.15) / 0.5);
      if (g > 0 && g < 1 && !calm) {
        ctx.globalCompositeOperation = 'lighter';
        put(ctx, light('#FFF4DC'), cx - tall * 0.2 + g * tall * 0.36, head - tall * 0.12, tall * 0.42 * Math.sin(g * Math.PI), tall * 0.05, 1, 0.5);
        put(ctx, light('#FFF4DC'), cx - tall * 0.2 + g * tall * 0.36, head - tall * 0.12, tall * 0.05, tall * 0.42 * Math.sin(g * Math.PI), 1, 0.5);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // ---- where a blow landed
    if (!calm && blowAge < 0.75 && hits.length) {
      const y = crown;
      drawQuake(ctx, cx, floor - tall * 0.03, tall, blowAge, hits.length * 13);
      drawNeedles(ctx, cx, y, tall * (0.62 + hits.length * 0.13), blowAge, '#FF9A2E', hits.length * 0.9);
      ctx.globalCompositeOperation = 'lighter';
      put(ctx, light('#FFD27A'), cx, y, tall * 0.8, tall * 0.46, (1 - blowAge / 0.24) * 0.9);
      ctx.globalCompositeOperation = 'source-over';
      const p = clamp01(blowAge / 0.36);
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = '#FFE7B0';
      ctx.lineWidth = 5 * (1 - p) + 0.5;
      ctx.beginPath();
      ctx.ellipse(cx, y, tall * (0.12 + 0.42 * easeOut(p)), tall * (0.05 + 0.16 * easeOut(p)), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      sparks(ctx, cx, y, tall * 0.62, blowAge, hits.length * 31, 22 + hits.length * 9);
    }

    // ---- steam: it bursts from the stand, covers the change, and thins out upwards
    if (u >= 0 && u < 2.6 && !calm) {
      for (let i = 0; i < 16; i++) {
        const late = noise(i + 7) * 0.16;
        const t = u - late;
        if (t < 0) continue;
        const life = 0.95 + noise(i + 30) * 1.3;
        const p = t / life;
        if (p >= 1) continue;
        const side = (i / 15) * 2 - 1;
        const x = cx + side * tall * (0.16 + 0.42 * easeOut(p)) + Math.sin(i * 5 + t * 2) * 6;
        const y = notch - tall * (noise(i + 60) * 0.78 + 0.02) - tall * 0.26 * p;
        const size = tall * (0.34 + 0.6 * easeOut(Math.min(1, t / 0.5)));
        const alpha = Math.min(1, t / 0.12) * (1 - p) ** 1.3 * (u < CLEAR ? 1 : 0.8);
        put(ctx, billow(i % 4), x, y, size, size, alpha, i + t * 0.25 * side);
      }
    }
    ctx.restore();
  };

  return {
    paint,
    blow() {
      if (!calm && !done && hits.length < BLOWS) due = Math.min(BLOWS, Math.max(due, hits.length) + 1);
      // a tap in the steam: it is seen, thank you
      else if (!done && hits.length === BLOWS && now - hits[BLOWS - 1]! > CLEAR) this.skip();
    },
    skip() {
      calm = true;
    },
    get done() {
      return done;
    },
  };
}
