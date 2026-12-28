/**
 * The break of a Radiant crystal. Nothing bursts: the shell turns to glass and shows the crystal's shadow
 * inside, everything is silent, then the glass opens like a flower. Light runs out of it and lies down on
 * the bench, a prism throws six soft colours over the room, and gold dust falls. The crystal, its plate
 * and its word belong to fxReveal.
 */
import type { CrackResult, GeodeDrawOptions } from '../shared/types';
import { drawRadiantShade } from './crystalRadiant';
import { clamp, easeInOut, easeOutBack, hash, sparkle, TAU } from './fxMath';
import { RADIANT_GLASS, registerFind, splitHold, type FindMoment, type FindPainter } from './fxReveal';
import { onRock, shellOf, stampShell } from './fxRarity';
import { glowSprite } from './fxSprites';
import { BOX_TOP, BOX_W, BOX_X } from './geodeSprites';
import { alpha, makeCanvas, remember } from './geodeUtil';

/** Seconds from the blow until the light breaks out. */
export const radiantOpensAt = (r: CrackResult, golden: boolean): number =>
  splitHold(r.rarity, golden, false, r.fever, !!r.jumpedFrom, true);

// ---------- the shell of glass ----------

const GLASS_PX = 384;
const glasses = new Map<string, HTMLCanvasElement>();

/** This rock's shell, blown in glass: a bright rim, a clear middle, and only a breath of its own stone. */
function glassOf(o: GeodeDrawOptions): HTMLCanvasElement {
  const { img, key: name } = shellOf(o);
  const key = `${name}|${img ? 1 : 0}`;
  const hit = glasses.get(key);
  if (hit) return hit;
  const out = makeCanvas(GLASS_PX, GLASS_PX);
  const c = out.getContext('2d')!;
  const at = (k: number): number => (k / BOX_W) * GLASS_PX;
  // the whole stone in pale light first
  stampShell(c, img, GLASS_PX);
  c.globalCompositeOperation = 'source-in';
  const body = c.createLinearGradient(0, at(0.4), at(2.4), at(2.4));
  body.addColorStop(0, '#F2FDFF');
  body.addColorStop(0.45, '#8FD6F2');
  body.addColorStop(1, '#4C8FCB');
  c.fillStyle = body;
  c.fillRect(0, 0, GLASS_PX, GLASS_PX);
  // then the middle is taken out again, softly: what is left is thick at the rim and thin in front
  c.globalCompositeOperation = 'destination-out';
  const hole = c.createRadialGradient(at(BOX_X), at(BOX_TOP + 0.04), at(0.2), at(BOX_X), at(BOX_TOP + 0.04), at(1.02));
  hole.addColorStop(0, 'rgba(0,0,0,0.84)');
  hole.addColorStop(0.62, 'rgba(0,0,0,0.72)');
  hole.addColorStop(0.86, 'rgba(0,0,0,0.38)');
  hole.addColorStop(1, 'rgba(0,0,0,0.1)');
  c.fillStyle = hole;
  c.fillRect(0, 0, GLASS_PX, GLASS_PX);
  c.globalCompositeOperation = 'source-atop';
  if (img) {
    // its ridges and gems still catch the lamp
    c.globalAlpha = 0.26;
    c.drawImage(img, 0, 0, GLASS_PX, GLASS_PX);
    c.globalAlpha = 1;
  }
  // two long reflections, as on a bottle
  c.lineCap = 'round';
  for (const [r, w, from, to, a] of [[0.76, 0.085, 3.5, 4.35, 0.85], [0.6, 0.034, 3.6, 4.1, 0.6], [0.8, 0.04, 0.35, 0.95, 0.5]] as const) {
    c.strokeStyle = `rgba(255,255,255,${a})`;
    c.lineWidth = at(w);
    c.beginPath();
    c.arc(at(BOX_X), at(BOX_TOP), at(r), from, to);
    c.stroke();
  }
  return remember(glasses, key, out, 4);
}

// ---------- the flower ----------

const PETAL_W = 132;
const PETAL_H = 256;
const petals = new Map<string, HTMLCanvasElement>();

/** One petal of the glass, its foot at the bottom middle, tinted by the crystal. */
function petalOf(color: string): HTMLCanvasElement {
  const hit = petals.get(color);
  if (hit) return hit;
  const img = makeCanvas(PETAL_W, PETAL_H);
  const c = img.getContext('2d')!;
  const leaf = (): void => {
    c.beginPath();
    c.moveTo(66, 250);
    c.bezierCurveTo(20, 214, 2, 128, 22, 74);
    c.bezierCurveTo(34, 42, 54, 24, 66, 6);
    c.bezierCurveTo(78, 24, 98, 42, 110, 74);
    c.bezierCurveTo(130, 128, 112, 214, 66, 250);
    c.closePath();
  };
  c.lineJoin = 'round';
  leaf();
  c.strokeStyle = 'rgba(18,44,74,0.6)';
  c.lineWidth = 8;
  c.stroke();
  const g = c.createLinearGradient(0, 250, 0, 6);
  g.addColorStop(0, 'rgba(255,236,170,0.92)');
  g.addColorStop(0.22, alpha(color, 0.78));
  g.addColorStop(0.6, 'rgba(112,204,250,0.6)');
  g.addColorStop(1, 'rgba(240,252,255,0.9)');
  c.fillStyle = g;
  c.fill();
  c.save();
  c.clip();
  // the shaded half, a vein, and the long reflection
  c.fillStyle = 'rgba(24,70,122,0.3)';
  c.beginPath();
  c.moveTo(66, 6);
  c.quadraticCurveTo(78, 130, 66, 250);
  c.lineTo(132, 250);
  c.lineTo(132, 6);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.72)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(66, 10);
  c.quadraticCurveTo(76, 130, 66, 250);
  c.stroke();
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(255,255,255,0.8)';
  c.lineWidth = 9;
  c.beginPath();
  c.moveTo(45, 62);
  c.quadraticCurveTo(20, 112, 28, 160);
  c.stroke();
  c.restore();
  // a rim of white gold
  leaf();
  c.strokeStyle = '#FFE9A8';
  c.lineWidth = 3.4;
  c.stroke();
  return remember(petals, color, img, 6);
}

/** Degrees from upright, and length in radii. The first row stands behind the crystal, the second before it. */
const BEHIND: ReadonlyArray<readonly [number, number]> = [[-80, 1.5], [80, 1.5], [-54, 1.72], [54, 1.72], [-27, 1.6], [27, 1.6]];
const BEFORE: ReadonlyArray<readonly [number, number]> = [[-104, 1.12], [104, 1.12], [-64, 0.72], [64, 0.72], [-24, 0.5], [24, 0.5]];
const FOOT = 0.72;

function petalRow(at: FindMoment, row: typeof BEHIND, wide: number, late: number): void {
  const { ctx, stage, since: u, calm } = at;
  const { x, y, r: R } = stage.geode;
  const img = petalOf(at.reveal.crystal.color);
  const base = ctx.globalAlpha;
  for (let i = 0; i < row.length; i++) {
    const [deg, long] = row[i]!;
    const pair = i >> 1;
    const k = calm ? 1 : clamp((u - late - pair * 0.05) / 0.62, 0, 1);
    // closed, they stand together like a bud as tall as the stone was; then each folds out and sways to rest
    const open = calm ? 1 : easeOutBack(k, 0.9);
    const breathe = calm ? 0 : Math.sin(u * 1.5 + i) * 0.016 * k;
    const size = R * (1.42 + (long - 1.42) * open);
    const w = R * wide * (0.62 + 0.38 * open);
    ctx.save();
    ctx.translate(x + Math.sign(deg) * R * 0.1 * open, y + R * FOOT);
    ctx.rotate(((deg * Math.PI) / 180) * (0.16 + 0.84 * open) + breathe);
    ctx.globalAlpha = base * clamp(u / 0.1, 0, 1);
    ctx.drawImage(img, -w / 2, -size, w, size);
    ctx.restore();
  }
  ctx.globalAlpha = base;
}

// ---------- the prism ----------

const FAN = 256;
let fan: HTMLCanvasElement | null = null;
/** Six colours leaving one point: soft at every edge, gone before they reach the end. */
function fanSprite(): HTMLCanvasElement {
  if (fan) return fan;
  const img = makeCanvas(FAN, FAN);
  const c = img.getContext('2d')!;
  c.globalCompositeOperation = 'lighter';
  const hues = ['255,92,92', '255,168,52', '255,236,96', '88,232,148', '84,176,255', '190,124,255'];
  const step = 0.105;
  hues.forEach((rgb, i) => {
    const mid = -Math.PI / 2 + (i - 2.5) * step;
    // built from thin slices, each colour melting into the next
    for (let j = -8; j <= 8; j++) {
      const a = 0.115 * (1 - Math.abs(j) / 9);
      const g = c.createRadialGradient(FAN / 2, FAN, 6, FAN / 2, FAN, FAN);
      g.addColorStop(0, `rgba(${rgb},0)`);
      g.addColorStop(0.2, `rgba(${rgb},${a})`);
      g.addColorStop(0.6, `rgba(${rgb},${a * 0.72})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(FAN / 2, FAN);
      const from = mid + (j / 9) * step;
      c.arc(FAN / 2, FAN, FAN, from, from + step * 0.62);
      c.closePath();
      c.fill();
    }
  });
  return (fan = img);
}

function prism(at: FindMoment): void {
  const { ctx, stage, since: u, calm } = at;
  const { x, y, r: R } = stage.geode;
  const base = ctx.globalAlpha;
  const come = easeInOut(clamp((u - 0.3) / 0.55, 0, 1));
  if (come <= 0) return;
  ctx.globalCompositeOperation = 'lighter';
  const long = R * 3.3;
  const w = long * 0.92;
  // (beside the two halves of a Mega two of them do: the room is paid for once more there)
  const fans = at.reveal.mega ? 2 : 3;
  for (let i = 0; i < fans; i++) {
    const sway = calm ? 0 : Math.sin(u * 0.75 + i * 2.1) * 0.1;
    ctx.save();
    ctx.translate(x, y - R * 0.3);
    ctx.rotate((i - (fans - 1) / 2) * 1.08 * (0.4 + 0.6 * come) + sway);
    ctx.globalAlpha = base * come * (fans === 3 && i === 1 ? 0.62 : 0.78);
    ctx.drawImage(fanSprite(), -w / 2, -long * (0.5 + 0.5 * come), w, long * (0.5 + 0.5 * come));
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = base;
}

// ---------- the ribbon ----------

const STEPS = 44;
/** The way the light takes, in radii from the rock's middle; below `BENCH` it lies on the table. */
const way = new Float32Array((STEPS + 1) * 2);
const BENCH = 0.8;
for (let i = 0; i <= STEPS; i++) {
  const s = i / STEPS;
  // out over the lip, down in a loose curl, then along the table in slow waves
  const fall = clamp(s / 0.3, 0, 1);
  const lie = clamp((s - 0.3) / 0.7, 0, 1);
  way[i * 2] = -0.1 - 0.42 * Math.sin(fall * Math.PI * 0.8) + lie * 2.15 - 0.15 * Math.sin(lie * Math.PI);
  way[i * 2 + 1] = 0.36 + (BENCH - 0.36) * fall * fall + 0.075 * Math.sin(lie * TAU * 1.4) * (1 - lie * 0.3);
}

function ribbon(at: FindMoment): void {
  const { ctx, stage, since: u, calm } = at;
  const { x, y, r: R } = stage.geode;
  const k = calm ? 1 : easeInOut(clamp((u - 0.1) / 0.85, 0, 1));
  const far = Math.floor(k * STEPS);
  if (far < 2) return;
  const base = ctx.globalAlpha;
  const life = clamp(u / 0.15, 0, 1);
  const drift = calm ? 0 : Math.sin(u * 2) * 0.02;
  const trace = (dy: number): void => {
    ctx.beginPath();
    for (let i = 0; i <= far; i++) {
      const px = x + way[i * 2]! * R;
      const py = y + (way[i * 2 + 1]! + dy + drift * Math.sin(i * 0.4)) * R;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const line = (dy: number, w: number, color: string, a: number): void => {
    trace(dy);
    ctx.globalAlpha = base * life * a;
    ctx.lineWidth = R * w;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  ctx.globalCompositeOperation = 'lighter';
  line(0, 0.34, '#FFB93A', 0.2);
  line(-0.05, 0.07, '#6FE3FF', 0.7);
  line(0.05, 0.07, '#FF8FC0', 0.7);
  ctx.globalCompositeOperation = 'source-over';
  line(0, 0.1, '#FFE28A', 0.95);
  line(-0.01, 0.045, '#FFFFFF', 1);
  // its head, while it still runs
  if (k < 1) {
    const px = x + way[far * 2]! * R;
    const py = y + way[far * 2 + 1]! * R;
    const s = R * 0.24;
    ctx.globalAlpha = base;
    ctx.drawImage(glowSprite('#FFF0B8'), px - s, py - s, s * 2, s * 2);
    sparkle(ctx, px, py, R * 0.13, '#FFFFFF');
  }
  ctx.globalAlpha = base;
}

/** Gold dust, two seconds of it, falling slowly through the colours. */
function dust(at: FindMoment): void {
  const { ctx, stage, since: u, width, calm, reveal: r } = at;
  if (calm) return;
  const R = stage.geode.r;
  const base = ctx.globalAlpha;
  for (let i = 0; i < 26; i++) {
    const t = (u - 0.2 - hash(i * 3.3) * 0.9) / (1.1 + hash(i * 1.9) * 0.7);
    if (t <= 0 || t >= 1) continue;
    const px = hash(i * 7.7 + r.seed) * width + Math.sin(u * 1.8 + i) * R * 0.12;
    const py = stage.y + 6 + t * (stage.h - 40);
    const s = R * (0.035 + hash(i * 5.1) * 0.05) * (0.55 + 0.45 * Math.abs(Math.sin(u * 6 + i)));
    sparkle(ctx, px, py, s, i % 4 ? '#FFD76A' : '#FFFBE6');
  }
  ctx.globalAlpha = base;
}

const radiantFind: FindPainter = {
  back(at) {
    const { ctx, stage, reveal: r, since: u } = at;
    const { x, y, r: R } = stage.geode;
    const base = ctx.globalAlpha;
    if (u >= 0) prism(at);
    // (out of a Mega the crystal comes from an open stone: there is no glass)
    const o = r.mega ? null : r.rock;
    // the glass comes up through the stone, and is gone as the petals let go
    const age = at.ms / 1000 - RADIANT_GLASS.from;
    const k = easeInOut(clamp(age / RADIANT_GLASS.takes, 0, 1));
    const left = 1 - clamp(u / 0.16, 0, 1);
    if (o && k > 0 && left > 0 && (!r.from || age > 0.2)) {
      const glow = R * (1.1 + 0.35 * k);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = base * k * 0.5 * left;
      ctx.drawImage(glowSprite('#9FE4FF'), x - glow, y - glow, glow * 2, glow * 2);
      ctx.globalCompositeOperation = 'source-over';
      // the shadow inside grows sharper, then the first light wakes in it
      if (u < 0) {
        ctx.globalAlpha = base * k;
        drawRadiantShade(ctx, r.crystal, x, y + R * 0.02, R * 1.32, clamp((u + 0.22) / 0.2, 0, 1), r.mirror);
      }
      ctx.save();
      onRock(ctx, o);
      ctx.globalAlpha = base * k * left;
      ctx.drawImage(glassOf(o), -BOX_X * o.r, -BOX_TOP * o.r, BOX_W * o.r, BOX_W * o.r);
      ctx.restore();
      // a hair of light runs down the seam, and everything waits
      const seam = clamp((u + 0.2) / 0.14, 0, 1);
      if (seam > 0 && u < 0.05) {
        ctx.globalAlpha = base;
        ctx.lineCap = 'round';
        for (const [w, color] of [[0.09, 'rgba(255,214,110,0.55)'], [0.028, '#FFFFFF']] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = R * w;
          ctx.beginPath();
          ctx.moveTo(x, y - R * 0.84);
          ctx.lineTo(x, y + R * (-0.84 + 1.6 * seam));
          ctx.stroke();
        }
      }
      ctx.globalAlpha = base;
    }
    // (the halves of a Mega would hide them)
    if (u >= 0 && !r.mega) petalRow(at, BEHIND, 0.86, 0);
  },
  front(at) {
    if (at.since < 0) return;
    dust(at);
  },
  near(at) {
    if (at.since < 0) return;
    petalRow(at, BEFORE, 0.62, 0.04);
    ribbon(at);
  },
};
registerFind('RADIANT', radiantFind);

// ---------- the same colours over the board ----------

/**
 * The board below the stage is a page, not a canvas: there the colours are one wide strip of them that
 * drifts across, moved by the compositor alone. It is made with the page and shown for a Radiant.
 */
let wash: HTMLElement | null = null;
let washing: Animation | null = null;
export function mountPrism(shell: HTMLElement | null): void {
  if (!shell || wash || typeof shell.animate !== 'function') return;
  const box = document.createElement('i');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:0;overflow:hidden;pointer-events:none;z-index:4;contain:strict;visibility:hidden';
  wash = document.createElement('i');
  wash.style.cssText = 'position:absolute;top:0;bottom:0;left:-60%;width:160%;opacity:0;'
    + 'background:linear-gradient(112deg,transparent 14%,rgba(255,92,92,.5) 24%,rgba(255,168,52,.5) 33%,rgba(255,236,96,.5) 42%,'
    + 'rgba(88,232,148,.5) 51%,rgba(84,176,255,.5) 60%,rgba(190,124,255,.5) 69%,transparent 80%)';
  box.append(wash);
  shell.append(box);
}
export function showPrism(opens: number, life: number, board: number, calm: boolean): void {
  if (!wash) return;
  const box = wash.parentElement!;
  box.style.height = `${board}px`;
  box.style.visibility = 'visible';
  washing?.cancel();
  const run = wash.animate(
    [
      { opacity: 0, transform: `translateX(${calm ? 30 : 0}%)` },
      { opacity: 0.55, offset: 0.35 },
      { opacity: 0.5, offset: 0.75 },
      { opacity: 0, transform: `translateX(${calm ? 30 : 44}%)` },
    ],
    { delay: (opens + 0.35) * 1000, duration: Math.max(0.6, life - opens - 0.35) * 1000, easing: 'ease-in-out' },
  );
  washing = run;
  run.onfinish = run.oncancel = () => {
    if (washing === run) box.style.visibility = 'hidden';
  };
}

