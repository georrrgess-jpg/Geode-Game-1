/**
 * The Re-cut wheel's stage show. The find lies on a jeweller's wheel inside the dial: a clean cut
 * facets it, swells its light and makes it a little bigger; a miss breaks a corner off, and the coins
 * that went with it show in red where the value was.
 */
import { getCrystal } from '../data/catalog';
import { dialRadius } from '../game/timingBar';
import type { Stage } from '../shared/layout';
import { displayFont, formatNum } from '../shared/theme';
import type { CrystalDef, GameEvent } from '../shared/types';
import { drawSpecimenSprite } from './crystalArt';
import { CRYSTAL_TIPS } from './crystalMeta';
import { clamp, easeOutBack, easeOutCubic, hash, roundRect, sparkle, TAU, type Ctx } from './fxMath';
import { flareSprite, FLARE_H, FLARE_W, glowSprite, splinterSprite, SPLINTER_H, SPLINTER_W } from './fxSprites';
import { reducedMotion } from './geodeUtil';
import { addLayer } from './layers';

const WORDS = ['CLEAN CUT!', 'SUPERB CUT!', 'MASTER CUT!'];
const LEAVE = 0.18; // seconds the wheel takes to go once the next rock lands
const STAND_TOP = 0.6; // the stand begins this far down a find's picture
const GROW = 0.11; // how much larger each clean cut makes the crystal

const s = {
  on: false,
  id: '',
  /** Seconds since the wheel opened, since the last cut was settled, since the stamp and the coins (-1: not yet), since it closed. */
  t: 0, resultT: 9, stampT: -1, paidT: -1, leaveT: 9,
  made: 0,
  result: null as 'win' | 'miss' | null,
  value: 0,
  /** Coins in hand before this cut is settled. */
  inHand: 0,
  best: 0,
  lost: 0,
  painted: false,
  dpr: 0,
};

// ------------------------------------------------------------------ pictures, each repainted in place

function paint(into: HTMLCanvasElement | null, w: number, h: number, dpr: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const c = into ?? document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * dpr));
  c.height = Math.max(1, Math.ceil(h * dpr));
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw(ctx);
  return c;
}

let wheel: HTMLCanvasElement | null = null;
let wheelKey = '';
/** Dark steel, turned in fine rings, with notches round the rim so its turning shows. */
function wheelSprite(D: number, dpr: number): HTMLCanvasElement {
  const key = `${D}|${dpr}`;
  if (wheel && key === wheelKey) return wheel;
  wheelKey = key;
  wheel = paint(wheel, D * 2, D * 2, dpr, (ctx) => {
    ctx.translate(D, D);
    const disc = (r: number, fill: string | CanvasGradient): void => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
    };
    disc(D, '#2A1204');
    const brass = ctx.createLinearGradient(0, -D, 0, D);
    brass.addColorStop(0, '#FFE79A');
    brass.addColorStop(0.5, '#C98216');
    brass.addColorStop(1, '#7A4706');
    disc(D - 1.5, brass);
    disc(D - 5, '#1B0B12');
    const steel = ctx.createRadialGradient(0, 0, 0, 0, 0, D - 6);
    steel.addColorStop(0, '#2C6A78');
    steel.addColorStop(0.55, '#123A48');
    steel.addColorStop(1, '#071A24');
    disc(D - 6, steel);
    ctx.lineWidth = 1;
    for (let r = 10; r < D - 16; r += 5) {
      ctx.strokeStyle = r % 10 === 0 ? 'rgba(190,240,255,0.07)' : 'rgba(0,8,14,0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFD567';
    for (let i = 0; i < 24; i++) {
      ctx.save();
      ctx.rotate((i / 24) * TAU);
      ctx.globalAlpha = i % 3 === 0 ? 0.9 : 0.4;
      ctx.fillRect(D - 14, -1, i % 3 === 0 ? 7 : 5, 2);
      ctx.restore();
    }
    // two soft fans of light, as on any turned metal
    for (const a of [-2.3, 0.84]) {
      ctx.fillStyle = 'rgba(190,240,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, D - 16, a - 0.32, a + 0.32);
      ctx.closePath();
      ctx.fill();
    }
  });
  return wheel;
}

/**
 * The stone after `cuts` clean cuts: its own picture laid over itself deepens the colour and hardens
 * every edge, and a brilliant's faces catch the light on the stone, not on its stand.
 */
function facets(ctx: Ctx, size: number, cuts: number): void {
  if (cuts <= 0) return;
  const own = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.2 + cuts * 0.13;
  ctx.drawImage(own, 0, 0);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, size, size * STAND_TOP);
  ctx.clip();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.translate(size / 2, size * 0.42);
  const n = 6 + cuts * 2;
  const inner = size * 0.19;
  const outer = size * 0.5;
  const at = (i: number, r: number): [number, number] => {
    const a = (i / n) * TAU - Math.PI / 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const face = (a: [number, number], b: [number, number], c: [number, number], i: number): void => {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.closePath();
    // lit from the upper left, with a flash on every third face
    const light = Math.cos((i / n) * TAU - Math.PI / 2 + 2.3);
    const k = 0.1 + cuts * 0.05;
    ctx.fillStyle = light > 0 || i % 3 === 0 ? `rgba(255,255,255,${k * (0.5 + Math.max(0, light))})` : `rgba(20,4,40,${k * -light})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + cuts * 0.05})`;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  };
  for (let i = 0; i < n; i++) {
    face(at(i, inner), at(i + 1, inner), at(i + 0.5, outer), i + 0.5);
    face(at(i - 0.5, outer), at(i + 0.5, outer), at(i, inner), i);
  }
  ctx.restore();
}

/** The corner a miss knocks off: everything beyond a jagged line across the stone's highest right point. */
const cornerOf = (c: CrystalDef): readonly [number, number] => {
  let best: readonly [number, number] = [0.42, -0.5];
  let score = 0.3;
  for (const t of CRYSTAL_TIPS[c.id] ?? []) if (t[0] - t[1] > score && t[1] < 0.2 && t[0] > 0) [best, score] = [t, t[0] - t[1]];
  return best;
};

function breakLine(ctx: Ctx, size: number, corner: readonly [number, number], beyond: boolean): void {
  const angle = Math.atan2(corner[1], corner[0]);
  const reach = Math.hypot(corner[0], corner[1]) * size * 0.5 * 0.42;
  ctx.translate(size / 2, size / 2);
  ctx.rotate(angle);
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const v = (i / 8 - 0.5) * size * 1.6;
    ctx.lineTo(reach + (hash(i * 3.3) - 0.5) * size * 0.09, v);
  }
  if (beyond) {
    ctx.lineTo(size, size);
    ctx.lineTo(size, -size);
    ctx.closePath();
  }
}

let cutStone: HTMLCanvasElement | null = null; // as it is now
let nextStone: HTMLCanvasElement | null = null; // after a clean cut
let chipped: HTMLCanvasElement | null = null;
let corner: HTMLCanvasElement | null = null;
let white: HTMLCanvasElement | null = null;

/** Everything this cut can end in, painted while the wheel opens, so the result itself paints nothing. */
function prepare(c: CrystalDef, size: number, dpr: number): void {
  const px = size * (1 + GROW * 3);
  const d = dpr * (1 + GROW * 3);
  const stone = (into: HTMLCanvasElement | null, cuts: number, after?: (ctx: Ctx) => void): HTMLCanvasElement =>
    paint(into, size, size, d, (ctx) => {
      drawSpecimenSprite(ctx, c, size / 2, size / 2, size, px, false);
      facets(ctx, size, cuts);
      after?.(ctx);
    });
  const tip = cornerOf(c);
  cutStone = stone(cutStone, s.made);
  nextStone = stone(nextStone, s.made + 1);
  chipped = stone(chipped, s.made, (ctx) => {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    breakLine(ctx, size, tip, true);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    breakLine(ctx, size, tip, false);
    ctx.lineJoin = 'round';
    for (const [w, style] of [[size * 0.13, 'rgba(30,8,40,0.5)'], [size * 0.07, 'rgba(255,255,255,0.75)']] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = style;
      ctx.stroke();
    }
    ctx.restore();
  });
  corner = stone(corner, s.made, (ctx) => {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    breakLine(ctx, size, tip, true);
    ctx.fill();
    ctx.restore();
  });
  white = stone(white, 0, (ctx) => {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);
  });
}

interface Words { key: string; canvas: HTMLCanvasElement | null; w: number; h: number }
const words = (): Words => ({ key: '', canvas: null, w: 0, h: 0 });
const word = words();
const figure = words();
const stamp = words();

/** Solid letters with a dark outline, readable on any scene. */
function lettering(into: Words, text: string, px: number, room: number, fill: readonly [string, string], dpr: number): Words {
  const key = `${text}|${px}|${room}|${dpr}|${document.fonts?.status}`;
  if (into.key === key) return into;
  into.key = key;
  const probe = (into.canvas ??= document.createElement('canvas')).getContext('2d')!;
  probe.font = displayFont(px);
  const wide = probe.measureText(text).width;
  const size = Math.min(px, (px * room) / Math.max(1, wide));
  into.w = Math.ceil((wide * size) / px) + 20;
  into.h = Math.ceil(size * 1.5);
  into.canvas = paint(into.canvas, into.w, into.h, dpr, (ctx) => {
    ctx.font = displayFont(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2A0F06';
    ctx.lineWidth = Math.max(5, size * 0.24);
    ctx.strokeText(text, into.w / 2, into.h / 2 + 2);
    const g = ctx.createLinearGradient(0, into.h * 0.2, 0, into.h * 0.8);
    g.addColorStop(0, fill[0]);
    g.addColorStop(1, fill[1]);
    ctx.fillStyle = g;
    ctx.fillText(text, into.w / 2, into.h / 2);
  });
  return into;
}

function stampSprite(dpr: number): Words {
  const key = `${dpr}|${document.fonts?.status}`;
  if (stamp.key === key) return stamp;
  stamp.key = key;
  stamp.w = 122;
  stamp.h = 38;
  stamp.canvas = paint(stamp.canvas, stamp.w, stamp.h, dpr, (ctx) => {
    for (const [inset, style] of [[1, '#4A0A0A'], [3, '#FFF0C2'], [5.5, '#C81E2A']] as const) {
      roundRect(ctx, inset, inset, stamp.w - inset * 2, stamp.h - inset * 2, 9 - inset);
      ctx.fillStyle = style;
      ctx.fill();
    }
    ctx.font = displayFont(18);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFF4DC';
    ctx.fillText('BEST CUT', stamp.w / 2, stamp.h / 2 + 1);
  });
  return stamp;
}

const blit = (ctx: Ctx, w: Words, x: number, y: number, scale: number): void => {
  if (w.canvas && scale > 0) ctx.drawImage(w.canvas, x - (w.w * scale) / 2, y - (w.h * scale) / 2, w.w * scale, w.h * scale);
};

// ------------------------------------------------------------------ the show

const wheelRadius = (stage: Stage): number =>
  Math.max(40, dialRadius(stage.dial, stage.y + stage.h, stage.y) - 20);

const DROP = ['#FFF3B0', '#FFFFFF', '#7CFFC0'];

function draw(ctx: Ctx, stage: Stage, time: number, dpr: number): void {
  const calm = reducedMotion();
  const D = wheelRadius(stage);
  const { x, y } = stage.dial;
  const c = getCrystal(s.id);
  const size = Math.round(D * 1.38);
  if (!s.painted || s.dpr !== dpr) {
    prepare(c, size, dpr);
    s.painted = true;
    s.dpr = dpr;
  }
  const { result, resultT: u, made } = s;
  const won = result === 'win';
  const missed = result === 'miss';
  const open = calm ? 1 : easeOutCubic(clamp(s.t / 0.24, 0, 1));
  const gone = s.on ? 0 : clamp(s.leaveT / LEAVE, 0, 1);
  ctx.save();
  ctx.globalAlpha *= Math.min(1, s.t / 0.1) * (1 - gone);
  const full = ctx.globalAlpha;

  // the wheel turns while a cut is on, and coasts to a stop when it is settled
  const w = D * 2 * (0.7 + 0.3 * open);
  ctx.save();
  ctx.translate(x, y);
  if (!calm) ctx.rotate(-s.t * (1.6 + made * 0.7));
  ctx.drawImage(wheelSprite(D, dpr), -w / 2, -w / 2, w, w);
  ctx.restore();

  // the light in the stone grows with every cut
  const cy = y - D * 0.2 + (calm ? 0 : Math.sin(time * 2) * D * 0.012);
  const swell = won ? (calm ? 1 : easeOutBack(clamp(u / 0.32, 0, 1), 2.6)) : 1;
  const grown = 1 + GROW * (won ? made - 1 + swell : made);
  const halo = size * (0.66 + 0.13 * made) * (missed ? 1 - 0.4 * clamp(u / 0.4, 0, 1) : 1);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = full * Math.min(1, 0.4 + made * 0.17) * (missed ? 0.5 : 1);
  ctx.drawImage(glowSprite(c.color2), x - halo, cy - halo, halo * 2, halo * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = full;

  const jolt = missed && !calm && u < 0.3 ? Math.sin(u * 85) * 5 * (1 - u / 0.3) : 0;
  const stone = missed ? chipped : won && u >= 0.05 ? nextStone : cutStone;
  const px = size * grown * (0.8 + 0.2 * open);
  if (stone) ctx.drawImage(stone, x - px / 2 + jolt, cy - px / 2, px, px);

  if (won) {
    if (u < 0.34 && white) {
      ctx.globalAlpha = full * (1 - u / 0.34) * 0.9;
      ctx.drawImage(white, x - px / 2, cy - px / 2, px, px);
    }
    if (!calm && u < 0.42) {
      // the stroke of the cut itself, then slivers leaving along it
      const k = u / 0.42;
      ctx.save();
      ctx.translate(x, cy);
      ctx.rotate(-0.7 + made * 0.55);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = full * (1 - k) ** 1.4;
      const long = D * (1.4 + 1.9 * easeOutCubic(k));
      const thin = D * 0.42 * (1 - k * 0.7);
      ctx.drawImage(flareSprite('#FFF6CC'), -long / 2, -thin / 2, long, (thin * FLARE_H * 2.6) / FLARE_W);
      ctx.restore();
    }
    if (!calm && u < 0.7) {
      const k = u / 0.7;
      for (let i = 0; i < 12; i++) {
        const a = hash(i * 7.1 + made) * TAU;
        const far = D * (0.35 + easeOutCubic(k) * (0.6 + hash(i * 2.3) * 0.7));
        const w2 = SPLINTER_W * (0.32 + hash(i) * 0.25);
        ctx.save();
        ctx.translate(x + Math.cos(a) * far, cy + Math.sin(a) * far + k * k * D * 0.35);
        ctx.rotate(a + u * 6 * (i % 2 ? 1 : -1));
        ctx.globalAlpha = full * (1 - k);
        ctx.drawImage(splinterSprite(c.color2), -w2 / 2, -w2, w2, (w2 * SPLINTER_H) / SPLINTER_W);
        ctx.restore();
      }
    }
    ctx.globalAlpha = full;
  } else if (missed && corner) {
    // the corner tumbles off the wheel
    const k = clamp(u / 0.75, 0, 1);
    if (k < 1) {
      const tip = cornerOf(c);
      ctx.save();
      const ox = tip[0] * px * 0.36;
      const oy = tip[1] * px * 0.36;
      ctx.translate(x + ox + D * 0.75 * k * (calm ? 0 : 1), cy + oy + (calm ? 0 : D * (-0.7 * k + 2.1 * k * k)));
      ctx.rotate(calm ? 0 : k * 3.4);
      ctx.globalAlpha = full * (1 - k ** 3);
      ctx.drawImage(corner, -px / 2 - ox, -px / 2 - oy, px, px);
      ctx.restore();
      ctx.globalAlpha = full;
    }
  }

  // points of light on the facets: more of them on a better cut
  const tips = CRYSTAL_TIPS[c.id];
  if (!missed && !calm) {
    for (let i = 0; i < 1 + made * 2; i++) {
      const g = (time * 0.75 + i * 0.37) % 1.4;
      if (g >= 0.5) continue;
      const spot = tips?.[i % tips.length] ?? [0.34, -0.48];
      const far = 0.42 - (i >= (tips?.length ?? 1) ? 0.2 : 0);
      sparkle(ctx, x + spot[0] * px * far, cy + spot[1] * px * far, D * (0.13 + made * 0.025) * Math.sin((g / 0.5) * Math.PI), DROP[i % 3]!);
    }
  }

  // the figure at the stone's foot: in hand, or lost
  const foot = y + D * (missed ? 0.3 : 0.66); // a loss is told clear of the coins still paid
  const room = D * 1.5;
  const lossShown = missed && u >= 0.08;
  const f = lossShown
    ? lettering(figure, `-${formatNum(s.lost)}`, Math.min(32, Math.round(D * 0.46)), room, ['#FF8A7A', '#FF2F3D'], dpr)
    : lettering(figure, formatNum(won ? s.value : s.inHand), Math.min(25, Math.round(D * 0.4)), room, ['#FFF3A8', '#FFB526'], dpr);
  const jump = calm || result === null ? 1 : 1 + 0.45 * (1 - easeOutCubic(clamp((u - 0.08) / 0.3, 0, 1)));
  ctx.globalAlpha = full * (missed ? clamp((0.95 - u) / 0.15, 0, 1) : clamp((0.5 - s.paidT) / 0.12, 0, 1)); // the payout's own figure takes over
  blit(ctx, f, x, foot, jump);
  ctx.globalAlpha = full;

  if (result && u < 1.3) {
    const text = won ? WORDS[Math.min(WORDS.length, Math.max(1, made)) - 1]! : 'CHIPPED';
    const label = lettering(word, text, 38, Math.min(stage.w - 24, D * 3), won ? ['#FFF08A', '#FF8A12'] : ['#FFC2A0', '#FF5A3C'], dpr);
    const slam = calm ? 1 : 1 + 0.9 * (1 - easeOutCubic(clamp(u / 0.14, 0, 1)));
    ctx.globalAlpha = full * clamp(u / 0.06, 0, 1) * clamp((1.3 - u) / 0.2, 0, 1);
    blit(ctx, label, x, Math.max(stage.y + label.h / 2, y - D * 0.98), slam);
    ctx.globalAlpha = full;
  }

  if (s.stampT >= 0) {
    const k = clamp(s.stampT / 0.16, 0, 1);
    const st = stampSprite(Math.max(2, dpr));
    ctx.save();
    ctx.translate(x + D * 0.72, y - D * 0.3); // on the rim, clear of the stone and the coins
    ctx.rotate(-0.2);
    ctx.globalAlpha = full * k;
    blit(ctx, st, 0, 0, Math.min(1, D / 78) * (calm ? 1 : 1 + 1.2 * (1 - easeOutCubic(k))));
    ctx.restore();
  }
  ctx.restore();
}

function close(): void {
  if (!s.on) return;
  s.on = false;
  s.leaveT = 0;
}

let lastDpr = 0;

addLayer({
  handle(e: GameEvent, view) {
    switch (e.type) {
      case 'recut-offer':
        s.id = e.crystalId;
        break;
      case 'recut-start': {
        if (!s.on) s.t = 0;
        s.on = true;
        s.result = null;
        s.resultT = 9;
        s.stampT = s.paidT = -1;
        s.painted = false;
        s.made = view.recutStage?.made ?? 0;
        s.best = view.recutStage?.best ?? 0;
        s.inHand = view.recutStage?.value ?? 0;
        break;
      }
      case 'recut-result':
        s.result = e.success ? 'win' : 'miss';
        s.resultT = 0;
        s.value = e.coins;
        s.lost = Math.max(0, s.inHand - e.coins);
        if (e.success) s.made = e.cut;
        if (e.success && e.final && s.best > 0 && e.coins > s.best) s.stampT = -0.35; // after the word has landed
        break;
      case 'payout':
        if (e.source !== 'recut' || !s.on) break;
        s.paidT = 0;
        if (s.result === 'win' && view.recutStage?.banked && s.stampT === -1 && s.best > 0 && e.coins > s.best) s.stampT = 0;
        break;
      case 'spawn':
        close();
        break;
    }
  },
  update(dt, view, stage) {
    if (s.on || s.leaveT < LEAVE) {
      s.t += dt;
      s.resultT += dt;
      if (s.stampT !== -1) s.stampT += dt;
      if (s.paidT >= 0) s.paidT += dt;
      if (!s.on) s.leaveT += dt;
    } else if (lastDpr > 0 && view.phase === 'IDLE' && view.time - view.geode.spawnedAt > 1) {
      wheelSprite(wheelRadius(stage), lastDpr); // made on a quiet bench, never as the wheel opens
    }
  },
  drawFront(ctx, view, stage, layout) {
    lastDpr = layout.dpr;
    if (s.id && (s.on || s.leaveT < LEAVE) && s.t > 0) draw(ctx, stage, view.time, layout.dpr);
  },
});
