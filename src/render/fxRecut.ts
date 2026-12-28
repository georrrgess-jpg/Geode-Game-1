/**
 * The Re-cut wheel's stage show. The find lies on a jeweller's wheel, a blade runs round its rim, and one
 * tap sets the cut. On the green the blade bites, stops short, and goes through the stone in a fan of sparks; the
 * stone turns its new facet to the light and its value rolls up; a miss lets a corner fall, which turns into coins, and says what is kept. Every number is read from
 * the engine, and every picture is painted while the choice is still open.
 */
import { getCrystal } from '../data/catalog';
import { RECUT_TIMEOUT } from '../game/balance';
import { inArc, type RecutDialState } from '../game/dialState';
import type { Stage } from '../shared/layout';
import { displayFont, formatNum } from '../shared/theme';
import type { CrystalDef, GameEvent, RenderView } from '../shared/types';
import { drawSpecimenSprite, specimenArrived } from './crystalArt';
import { CRYSTAL_TIPS } from './crystalMeta';
import { bakeGlyphs, drawFigures, figuresWidth } from './fxGold';
import { clamp, easeInOut, easeOutBack, easeOutCubic, hash, sparkle, TAU, type Ctx } from './fxMath';
import { coinSprite, glowSprite, splinterSprite, SPLINTER_H, SPLINTER_W } from './fxSprites';
import { beamSprite } from './geodeSprites';
import { dprOf, makeCanvas, reducedMotion } from './geodeUtil';
import { addLayer } from './layers';
import { rehearse } from './rehearse';
import { dim } from './stageLight';

/** Seconds from the tap: what a clean cut does, and when. */
const WIN = { bite: 0.05, line: 0.12, facet: 0.21, turn: 0.28, roll: 0.42, rolled: 0.76, stamp: 0.68 };
/** The blade is back on the rim by then. */
const HOME = 0.42;
/** And a miss: shorter, and nothing in it is loud. */
const MISS = { fall: 0.03, kept: 0.12, coins: 0.3, end: 0.65 };
const WORDS = ['Clean cut!', 'Superb cut!', 'Master cut!'];
const LEAVE = 0.18; // seconds the wheel takes to go once the next rock lands
const STAND_TOP = 0.6; // the stand begins this far down a find's picture
const GROW = 0.05; // how much larger the stone stays after each clean cut
const TAIL = (40 / 180) * Math.PI;
/** Half the width of the track the blade runs in, and how far the frame reaches beyond the track's middle. */
const TRACK = 10;
const RIM = 16;
const CAPTION = 24;
/** How dark the shell, the bench and the hammer behind the wheel get; the room itself goes a little further. */
const VEIL = 0.46;
const ROOM = 0.82;
const GOLD = ['#FFE27A', '#FFF6D0'] as const;
const WARM = '#FFB62E';
/** The light a third cut runs through. */
const HUES = ['#FF6B6B', '#FFB43A', '#FFF06A', '#6CF09A', '#5AC8FF', '#C08BFF', '#FF7AD0'] as const;

const s = {
  on: false,
  id: '',
  /** Seconds since the wheel opened, since the last cut was settled, since the coins (-1: not yet), since it closed. */
  t: 0, resultT: 9, paidT: -1, leaveT: 9,
  made: 0,
  result: null as 'win' | 'miss' | null,
  /** Where the blade stood at the tap. */
  angle: 0,
  value: 0,
  /** Coins in hand before this cut is settled. */
  inHand: 0,
  best: 0,
  win: 0,
};
/** The wheel says what a cut paid, so the usual sum over the rock keeps quiet. */
let hush = false;
export const cutTells = (): boolean => hush;

// ------------------------------------------------------------------ where it stands

interface Place { x: number; y: number; R: number; caption: number; font: number }
const place: Place = { x: 0, y: 0, R: 0, caption: 0, font: 0 };
/** As large as the stage lets it be, with room for one line under it; on low stages it moves off the rock's centre. */
function placeOf(stage: Stage): Place {
  const { x, y, r } = stage.geode;
  const line = stage.h < 260 ? CAPTION - 4 : CAPTION;
  place.R = Math.round(Math.min(r * 1.18, (stage.h - line - 8) / 2 - RIM, stage.w / 2 - RIM - 6));
  const reach = place.R + RIM;
  place.x = x;
  place.y = Math.round(clamp(y, stage.y + 4 + reach, stage.y + stage.h - 4 - line - reach));
  place.caption = place.y + reach + line / 2 + 1;
  place.font = line - 5;
  return place;
}

// ------------------------------------------------------------------ pictures, each repainted in place

const surfaces = new Map<string, HTMLCanvasElement>();
/** One canvas for each name, made ahead and painted over whenever its picture changes. */
function paint(name: string, w: number, h: number, dpr: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const pw = Math.max(1, Math.ceil(w * dpr));
  const ph = Math.max(1, Math.ceil(h * dpr));
  let c = surfaces.get(name);
  if (!c) surfaces.set(name, (c = makeCanvas(pw, ph)));
  c.width = pw;
  c.height = ph;
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw(ctx);
  return c;
}

const keys = new Map<string, string>();
/** True when a picture has to be painted again. Ask only right before painting it. */
const stale = (name: string, key: string): boolean => (keys.get(name) === key && surfaces.has(name) ? false : (keys.delete(name), true));
const kept = (name: string, key: string): HTMLCanvasElement => (keys.set(name, key), surfaces.get(name)!);

const circle = (ctx: Ctx, r: number, fill: string | CanvasGradient): void => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
};
const ringPath = (ctx: Ctx, r: number, width: number, style: string | CanvasGradient): void => {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
};
function metal(ctx: Ctx, r: number, stops: readonly string[]): CanvasGradient {
  const g = ctx.createLinearGradient(-r * 0.6, -r, r * 0.6, r);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

/** The frame: a cast brass ring with a walnut channel, twelve set stones and a scale the blade runs along. */
function frameSprite(R: number, dpr: number): HTMLCanvasElement {
  const key = `${R}|${dpr}`;
  if (!stale('frame', key)) return surfaces.get('frame')!;
  const half = R + RIM;
  paint('frame', half * 2, half * 2, dpr, (ctx) => {
    ctx.translate(half, half);
    ringPath(ctx, R, RIM * 2 - 1, '#2A130C');
    ringPath(ctx, R, RIM * 2 - 4, metal(ctx, R, ['#FFF0B4', '#FFC53F', '#A8620C', '#FFC53F', '#7A4206']));
    ringPath(ctx, R + RIM - 4.4, 1.2, 'rgba(255,250,214,0.75)');
    ringPath(ctx, R, TRACK * 2 + 3, '#2A130C');
    const wood = ctx.createRadialGradient(0, 0, R - TRACK, 0, 0, R + TRACK);
    wood.addColorStop(0, '#1C0D07');
    wood.addColorStop(0.5, '#4A2614');
    wood.addColorStop(1, '#1C0D07');
    ringPath(ctx, R, TRACK * 2, wood);
    for (let i = 0; i < 72; i++) {
      const long = i % 6 === 0;
      ctx.save();
      ctx.rotate((i / 72) * TAU);
      ctx.fillStyle = long ? 'rgba(255,224,150,0.6)' : 'rgba(255,224,150,0.22)';
      ctx.fillRect(R - TRACK + 2, -0.6, long ? 6 : 3.5, 1.2);
      ctx.restore();
    }
    // set stones on the outer lip
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate(((i + 0.5) / 12) * TAU);
      ctx.translate(R + TRACK + 3.4, 0);
      circle(ctx, 2.7, '#2A130C');
      circle(ctx, 1.9, i % 2 ? '#2CC4B0' : '#FFF0B4');
      ctx.restore();
    }
  });
  return kept('frame', key);
}

/** The lap the stone lies on: dark steel turned in fine rings, so its turning shows. */
function lapSprite(D: number, dpr: number): HTMLCanvasElement {
  const key = `${D}|${dpr}`;
  if (!stale('lap', key)) return surfaces.get('lap')!;
  paint('lap', D * 2, D * 2, dpr, (ctx) => {
    ctx.translate(D, D);
    const steel = ctx.createRadialGradient(0, 0, 0, 0, 0, D);
    steel.addColorStop(0, '#1B8078');
    steel.addColorStop(0.5, '#0C5254');
    steel.addColorStop(1, '#052427');
    circle(ctx, D, steel);
    ctx.lineWidth = 1;
    for (let r = 12; r < D - 6; r += 4) ringPath(ctx, r, 1, r % 8 === 0 ? 'rgba(200,255,240,0.09)' : 'rgba(0,14,16,0.24)');
    // four soft fans of light, as on any turned metal
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + 0.5;
      const wide = i % 2 ? 0.16 : 0.3;
      for (const k of [1, 0.55]) {
        ctx.fillStyle = 'rgba(200,255,240,0.06)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, D - 3, a - wide * k, a + wide * k);
        ctx.closePath();
        ctx.fill();
      }
    }
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * TAU);
      ctx.fillStyle = i % 2 ? 'rgba(255,214,120,0.35)' : 'rgba(255,214,120,0.75)';
      ctx.fillRect(D - 9, -1, 6, 2);
      ctx.restore();
    }
    ringPath(ctx, D - 1, 2, 'rgba(0,10,12,0.6)');
  });
  return kept('lap', key);
}

const BLADE_W = 26;
const BLADE_H = TRACK * 2 + 22;
/** The blade, pointing down at the stone; its middle lies on the track. */
function bladeSprite(dpr: number): HTMLCanvasElement {
  const key = `${dpr}`;
  if (!stale('blade', key)) return surfaces.get('blade')!;
  paint('blade', BLADE_W, BLADE_H, dpr, (ctx) => {
    ctx.translate(BLADE_W / 2, 0);
    ctx.lineJoin = 'round';
    const shape = (pts: readonly number[], fill: string | CanvasGradient, ink = 3): void => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i]!, pts[i + 1]!);
      ctx.closePath();
      if (ink) {
        ctx.strokeStyle = '#2A130C';
        ctx.lineWidth = ink;
        ctx.stroke();
      }
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const steel = ctx.createLinearGradient(-6, 0, 6, 0);
    steel.addColorStop(0, '#FFFFFF');
    steel.addColorStop(0.5, '#E4F4FF');
    steel.addColorStop(0.52, '#9FC0D4');
    steel.addColorStop(1, '#D8ECF8');
    shape([-5.5, 14, 5.5, 14, 3.4, BLADE_H - 9, 0, BLADE_H - 3, -3.4, BLADE_H - 9], steel);
    const brass = ctx.createLinearGradient(-9, 0, 9, 0);
    brass.addColorStop(0, '#FFF0B4');
    brass.addColorStop(0.5, '#FFC53F');
    brass.addColorStop(1, '#A8620C');
    shape([-8.5, 5, -5, 2, 5, 2, 8.5, 5, 6.5, 17, -6.5, 17], brass);
    shape([0, 4.5, 4.4, 9.5, 0, 14.5, -4.4, 9.5], '#E5324A', 1.6);
    shape([0, 4.5, 0, 9.5, -4.4, 9.5], '#FF9AA6', 0);
  });
  return kept('blade', key);
}

const BADGE = 44;
/** Which cut this was, struck in gold: 1/3. */
function badgeSprite(cut: number, dpr: number): HTMLCanvasElement {
  const key = `${cut}|${dpr}|${document.fonts?.status}`;
  if (!stale('badge', key)) return surfaces.get('badge')!;
  paint('badge', BADGE, BADGE, dpr, (ctx) => {
    ctx.translate(BADGE / 2, BADGE / 2);
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const r = i % 2 ? 18.4 : 20.6;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#2A130C';
    ctx.stroke();
    ctx.fillStyle = metal(ctx, 20, ['#FFF6CC', '#FFC53F', '#A8620C']);
    ctx.fill();
    circle(ctx, 14.6, '#7A3F06');
    circle(ctx, 13.4, metal(ctx, 13, ['#22B866', '#0E7A3C']));
    ctx.font = displayFont(15);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeText(`${cut}/3`, 0, 0.8);
    ctx.fillStyle = '#FFF4DC';
    ctx.fillText(`${cut}/3`, 0, 0.8);
  });
  return kept('badge', key);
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
  ctx.globalAlpha = 0.26 + cuts * 0.08;
  ctx.drawImage(own, 0, 0);
  // and a cut stone gives back more light than it did
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.14;
  ctx.drawImage(own, 0, 0, own.width, own.height * STAND_TOP, 0, 0, own.width, own.height * STAND_TOP);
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
    const k = 0.18;
    ctx.fillStyle = light > 0 || i % 3 === 0 ? `rgba(255,255,255,${k * (0.5 + Math.max(0, light))})` : `rgba(20,4,40,${(k + cuts * 0.05) * -light})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.24 + cuts * 0.08})`;
    ctx.lineWidth = 1.2;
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
  // (a corner, never half the stone)
  const reach = Math.max(size * 0.3, Math.hypot(corner[0], corner[1]) * size * 0.37);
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
/** Only the stone breaks, never the stand it is held in. */
function aboveStand(ctx: Ctx, size: number): void {
  ctx.beginPath();
  ctx.rect(0, 0, size, size * 0.56);
  ctx.clip();
}


let cutStone: HTMLCanvasElement | null = null; // as it is now
let nextStone: HTMLCanvasElement | null = null; // after a clean cut
let odd = false; // which of the two canvases holds the stone as it is

/** The find and the cut the stones are painted for, and how many cuts the stone as it is has had. */
let ready = '';
let readyFor = 0;

/** What is still to be painted for this cut, one picture a frame while the choice is open. */
const jobs: Array<() => void> = [];

/** Everything this cut can end in. The two stones change places, so nothing is painted twice. */
function plan(c: CrystalDef, size: number, dpr: number, made: number, fresh: boolean): void {
  jobs.length = 0;
  const d = Math.min(3, dpr * (1 + GROW * 2));
  const rest = size * (1 + GROW * 2);
  const stone = (name: string, cuts: number, after?: (ctx: Ctx) => void) => (): HTMLCanvasElement =>
    paint(name, size, size, d, (ctx) => {
      drawSpecimenSprite(ctx, c, size / 2, size / 2, size, rest, false);
      facets(ctx, size, cuts);
      after?.(ctx);
    });
  const tip = cornerOf(c);
  jobs.push(() => {
    // lights and slivers in the stone's own colour; the shared ones may have been dropped since the rock landed
    splinterSprite(c.color2);
    for (const hue of [c.color2, GOLD[0], WARM, '#5AC8FF']) glowSprite(hue);
    beamSprite(14, HUES);
    badgeSprite(made + 1, dpr);
  });
  const [here, there] = odd ? ['stone-b', 'stone-a'] : ['stone-a', 'stone-b'];
  if (fresh) jobs.push(() => (cutStone = stone(here!, made)()));
  else cutStone = nextStone;
  jobs.push(
    () => (nextStone = stone(there!, made + 1)()),
    stone('chipped', made, (ctx) => {
      ctx.save();
      aboveStand(ctx, size);
      ctx.globalCompositeOperation = 'destination-out';
      breakLine(ctx, size, tip, true);
      ctx.fill();
      ctx.restore();
      // a fresh break: bright along the edge, a little shade behind it
      ctx.save();
      aboveStand(ctx, size);
      ctx.globalCompositeOperation = 'source-atop';
      breakLine(ctx, size, tip, false);
      ctx.lineJoin = 'round';
      for (const [w, style] of [[size * 0.1, 'rgba(255,255,255,0.22)'], [size * 0.03, 'rgba(255,255,255,0.8)']] as const) {
        ctx.lineWidth = w;
        ctx.strokeStyle = style;
        ctx.stroke();
      }
      ctx.restore();
    }),
    stone('corner', made, (ctx) => {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      breakLine(ctx, size, tip, true);
      ctx.fill();
      ctx.restore();
      ctx.clearRect(0, size * 0.56, size, size);
    }),
  );
}
const finish = (): void => {
  while (jobs.length) jobs.shift()!();
};

interface Line { key: string; text: string; w: number; h: number }
const lines: Record<'ask' | 'said', Line> = { ask: { key: '', text: '', w: 0, h: 0 }, said: { key: '', text: '', w: 0, h: 0 } };

/** One line of outlined letters, painted once for each text. */
function line(name: 'ask' | 'said', text: string, px: number, room: number, fill: readonly [string, string], dpr: number): Line {
  const into = lines[name];
  const key = `${text}|${px}|${room}|${dpr}|${document.fonts?.status}`;
  if (into.key === key) return into;
  const probe = (surfaces.get(name) ?? paint(name, 1, 1, 1, () => {})).getContext('2d')!;
  probe.font = displayFont(px);
  const wide = probe.measureText(text).width;
  const size = Math.min(px, (px * room) / Math.max(1, wide));
  into.key = key;
  into.text = text;
  into.w = Math.ceil((wide * size) / px + size * 0.5);
  into.h = Math.ceil(size * 1.4);
  paint(name, into.w, into.h, dpr, (ctx) => {
    ctx.font = displayFont(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2A130C';
    ctx.lineWidth = Math.max(4, size * 0.24);
    ctx.strokeText(text, into.w / 2, into.h / 2 + 1);
    const g = ctx.createLinearGradient(0, into.h * 0.2, 0, into.h * 0.8);
    g.addColorStop(0, fill[0]);
    g.addColorStop(1, fill[1]);
    ctx.fillStyle = g;
    ctx.fillText(text, into.w / 2, into.h / 2);
  });
  return into;
}
const putLine = (ctx: Ctx, name: 'ask' | 'said', l: Line, x: number, y: number, k = 1): void => {
  if (k > 0) ctx.drawImage(surfaces.get(name)!, x - (l.w * k) / 2, y - (l.h * k) / 2, l.w * k, l.h * k);
};

/** The canvas words on show now, for the check that nothing written meets anything else. */
export function cutWords(out: Array<{ text: string; x: number; y: number; w: number; h: number }>, stage: Stage): void {
  if (!s.on) return;
  const p = placeOf(stage);
  const l = s.result === null || s.result === 'miss' ? lines.ask : lines.said;
  if (l.text && s.result !== 'miss') out.push({ text: l.text, x: p.x - l.w / 2, y: p.caption - l.h / 2, w: l.w, h: l.h });
}

// ------------------------------------------------------------------ the show

/** The value under the stone, formatted only when it changes. */
let figureOf = -1;
let figure = '';
function figureFor(v: number): string {
  if (v !== figureOf) {
    figureOf = v;
    figure = formatNum(v);
  }
  return figure;
}

const inDisc = (R: number): number => R - RIM;
const stoneSize = (R: number): number => Math.round(inDisc(R) * 1.52);

function arc(ctx: Ctx, x: number, y: number, r: number, from: number, to: number, width: number, style: string): void {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.stroke();
}

/** The green to hit: it breathes once a second, and lights up while the blade is over it. */
function drawGreen(ctx: Ctx, p: Place, d: RecutDialState, time: number, lit: boolean, calm: boolean): void {
  const { x, y, R } = p;
  const from = d.windowStart;
  const to = from + d.windowSize;
  const breath = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * TAU);
  const full = ctx.globalAlpha;
  ctx.lineCap = 'round';
  ctx.globalAlpha = full * (lit ? 0.6 : 0.22 + 0.24 * breath);
  arc(ctx, x, y, R, from, to, TRACK * 2 + (lit ? 16 : 8 + 5 * breath), '#8CF0B4');
  ctx.globalAlpha = full;
  ctx.lineCap = 'butt';
  arc(ctx, x, y, R, from, to, TRACK * 2 + 2, '#06351A');
  arc(ctx, x, y, R, from + 0.02, to - 0.02, TRACK * 2 - 2, lit ? '#35E07E' : '#22B866');
  arc(ctx, x, y, R + 2.5, from + 0.035, to - 0.035, TRACK, lit ? '#B8FFD2' : '#5FE39A');
  arc(ctx, x, y, R + TRACK - 4, from + 0.05, to - 0.05, 2.2, '#EFFFF4');
}

/** How far along its way from the rim to the heart of the stone the blade is: it meets the edge, sticks, and goes through. */
function bladeWay(u: number): number {
  const edge = 0.42;
  if (u < WIN.bite) return edge * easeOutCubic(u / WIN.bite);
  if (u < WIN.line) return edge + 0.03 * ((u - WIN.bite) / (WIN.line - WIN.bite));
  if (u < WIN.facet) return edge + (1 - edge) * easeOutCubic((u - WIN.line) / (WIN.facet - WIN.line));
  return 1 - easeInOut(clamp((u - WIN.facet) / (HOME - WIN.facet), 0, 1));
}

function drawBlade(ctx: Ctx, p: Place, angle: number, dpr: number, back: number, low = 0): void {
  const mid = BLADE_H / 2 - 3;
  ctx.save();
  ctx.translate(p.x + Math.cos(angle) * (p.R + back), p.y + Math.sin(angle) * (p.R + back) + low);
  ctx.rotate(angle + Math.PI / 2);
  ctx.drawImage(bladeSprite(dpr), -BLADE_W / 2, -mid, BLADE_W, BLADE_H);
  ctx.restore();
}

/** A clean cut rings through the frame: two lights run round it from the blade and meet as the value rolls. */
function drawRing(ctx: Ctx, p: Place, u: number, full: number): void {
  const k = clamp((u - WIN.facet) / (WIN.roll - WIN.facet), 0, 1);
  const fade = clamp((WIN.stamp + 0.1 - u) / 0.25, 0, 1);
  if (k <= 0 || fade <= 0) return;
  const head = easeInOut(k) * Math.PI;
  const tail = Math.max(0, head - 1.1);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const [w, a, style] of [[RIM * 2 - 4, 0.35, '#FFC53F'], [9, 0.8, '#FFF0B4'], [3, 1, '#FFFFFF']] as const) {
    ctx.globalAlpha = full * fade * a;
    arc(ctx, p.x, p.y, p.R, s.angle + tail, s.angle + head, w, style);
    arc(ctx, p.x, p.y, p.R, s.angle - head, s.angle - tail, w, style);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = full;
}

/** Three cuts done: the whole room answers, through every colour the stone has. */
function drawMaster(ctx: Ctx, p: Place, u: number, full: number, calm: boolean): void {
  const k = clamp((u - WIN.facet) / 0.25, 0, 1);
  if (k <= 0) return;
  const size = p.R * 2.15;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (!calm) ctx.rotate(u * 0.35);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = full * 0.5 * k;
  ctx.drawImage(beamSprite(14, HUES), -size, -size, size * 2, size * 2);
  ctx.restore();
}

/** The light in and round the stone: its own colour, a second one after two cuts, every colour after three. */
function drawLight(ctx: Ctx, p: Place, cy: number, size: number, c: CrystalDef, lit: number, time: number, full: number, calm: boolean): void {
  ctx.globalCompositeOperation = 'lighter';
  const halo = size * (0.6 + 0.07 * lit);
  ctx.globalAlpha = full * Math.min(1, 0.42 + lit * 0.14);
  ctx.drawImage(glowSprite(c.color2), p.x - halo, cy - halo, halo * 2, halo * 2);
  if (lit > 1) {
    const turn = calm ? 0.6 : time * 0.9;
    const ox = Math.cos(turn) * size * 0.2;
    const oy = Math.sin(turn) * size * 0.12;
    ctx.globalAlpha = full * 0.7 * Math.min(1, lit - 1);
    ctx.drawImage(glowSprite(c.color2 === GOLD[0] ? '#5AC8FF' : GOLD[0]), p.x + ox - halo * 0.7, cy + oy - halo * 0.7, halo * 1.4, halo * 1.4);
  }
  if (lit > 2) {
    const at = calm ? 0 : (time * 5) % HUES.length;
    const i = Math.floor(at);
    const k = at - i;
    for (const [hue, a] of [[HUES[i]!, 1 - k], [HUES[(i + 1) % HUES.length]!, k]] as const) {
      ctx.globalAlpha = full * 0.8 * a;
      ctx.drawImage(glowSprite(hue), p.x - halo * 1.1, cy - halo * 1.1, halo * 2.2, halo * 2.2);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = full;
}

/** Sparks thrown back at the blade: a burst while it sticks at the edge, then a fan all along the cut. */
function drawSparks(ctx: Ctx, p: Place, cy: number, size: number, u: number, full: number): void {
  const n = 16 + s.made * 8;
  const biting = n * 0.4;
  const [ax, ay] = [Math.cos(s.angle), Math.sin(s.angle)];
  const reach = size * (0.9 + s.made * 0.18);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  // three ages, one path each: white hot, gold, and the last ember
  for (let age = 0; age < 3; age++) {
    ctx.beginPath();
    let some = false;
    for (let i = 0; i < n; i++) {
      const early = i < biting;
      const along = early ? 0 : (i - biting) / (n - biting);
      const v = (u - (early ? WIN.bite + (i / biting) * 0.05 : WIN.line + along * (WIN.facet - WIN.line))) / (0.22 + hash(i * 7.1) * 0.2);
      if (v <= 0 || v >= 1 || Math.floor(v * 3) !== age) continue;
      some = true;
      // from the stone's edge to its far side
      const from = (early ? 0.5 : 0.5 - along) * size * 0.8;
      const way = s.angle + (hash(i * 3.3 + s.made) - 0.5) * 2.2;
      const far = reach * (0.3 + hash(i * 5.7) * 0.7);
      const at = (k: number): [number, number] => {
        const out = far * easeOutCubic(k);
        return [p.x + ax * from + Math.cos(way) * out, cy + ay * from + Math.sin(way) * out + size * 0.34 * k * k];
      };
      ctx.moveTo(...at(Math.max(0, v - 0.13)));
      ctx.lineTo(...at(v));
    }
    if (!some) continue;
    ctx.globalAlpha = full * [1, 0.9, 0.5][age]!;
    ctx.strokeStyle = ['#FFFFFF', '#FFD870', '#FF8A2A'][age]!;
    ctx.lineWidth = [3.4, 2.6, 1.8][age]!;
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = full;
}

/** The new facet catches the lamp: a slanted band of light goes over the stone once it has turned. */
function drawGlint(ctx: Ctx, picture: HTMLCanvasElement, x: number, cy: number, px: number, u: number, full: number): void {
  const k = clamp((u - 0.5) / 0.3, 0, 1);
  if (k <= 0 || k >= 1) return;
  const mid = x + px * (k * 1.5 - 0.75);
  const wide = px * 0.13;
  const lean = px * 0.16;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(mid - wide + lean, cy - px / 2);
  ctx.lineTo(mid + wide + lean, cy - px / 2);
  ctx.lineTo(mid + wide - lean, cy + px / 2);
  ctx.lineTo(mid - wide - lean, cy + px / 2);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = full * 0.9;
  ctx.drawImage(picture, x - px / 2, cy - px / 2, px, px);
  ctx.restore();
}

/** The cut itself: one white line from the blade through the stone, then three slivers fall away from it. */
function drawCut(ctx: Ctx, p: Place, cy: number, size: number, c: CrystalDef, u: number, full: number, calm: boolean): void {
  const run = clamp((u - WIN.line) / (WIN.facet - WIN.line), 0, 1);
  const fade = clamp((0.42 - u) / 0.18, 0, 1);
  if (run > 0 && fade > 0) {
    const fx = p.x + Math.cos(s.angle) * (p.R - TRACK);
    const fy = p.y + Math.sin(s.angle) * (p.R - TRACK);
    // through the heart of the stone, and out at the other side
    const tx = p.x - (fx - p.x) * 0.92;
    const ty = cy - (fy - cy) * 0.92;
    ctx.lineCap = 'round';
    for (const [w, style, a] of [[15, c.color2, 0.35], [7, '#FFF6D0', 0.75], [2.6, '#FFFFFF', 1]] as const) {
      ctx.globalAlpha = full * fade * a;
      ctx.strokeStyle = style;
      ctx.lineWidth = w * (0.4 + 0.6 * fade);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + (tx - fx) * run, fy + (ty - fy) * run);
      ctx.stroke();
    }
  }
  if (!calm) drawSparks(ctx, p, cy, size, u, full);
  if (calm || u < WIN.facet || u > 0.83) return;
  const k = (u - WIN.facet) / 0.62;
  const side = Math.sin(s.angle) > 0 ? -1 : 1;
  for (let i = 0; i < 3; i++) {
    const w = SPLINTER_W * (size / 157) * (0.85 + hash(i * 3.7 + s.made) * 0.35);
    const h = (w * SPLINTER_H) / SPLINTER_W;
    const out = (i - 1) * 0.34 + (hash(i + s.made * 5.1) - 0.5) * 0.12;
    ctx.save();
    ctx.translate(p.x + size * (out + out * 1.1 * k), cy + size * (side * 0.04 - 0.12 - 0.35 * k + 1.15 * k * k));
    ctx.rotate(out * 2 + k * 5 * (i % 2 ? 1 : -1));
    ctx.globalAlpha = full * (1 - k ** 3);
    ctx.drawImage(splinterSprite(c.color2), -w / 2, -h / 2, w, h);
    ctx.restore();
  }
}

/** The corner tips over, falls on the lap and is coins before it stops: nothing is thrown away. */
function drawCorner(ctx: Ctx, p: Place, cy: number, size: number, c: CrystalDef, u: number, full: number, calm: boolean): void {
  const corner = surfaces.get('corner');
  const tip = cornerOf(c);
  const ox = tip[0] * size * 0.36;
  const oy = tip[1] * size * 0.36;
  const k = clamp((u - MISS.fall) / (MISS.coins + 0.08 - MISS.fall), 0, 1);
  const lx = p.x + ox + size * 0.16;
  const ly = p.y + inDisc(p.R) * 0.3;
  if (k < 1 && corner) {
    ctx.save();
    ctx.translate(p.x + ox + (calm ? 0 : size * 0.16 * k), cy + oy + (calm ? 0 : (ly - cy - oy) * k * k));
    if (!calm) ctx.rotate(k * 1.1);
    ctx.globalAlpha = full * clamp((1 - k) / 0.25, 0, 1);
    ctx.drawImage(corner, -size / 2 - ox, -size / 2 - oy, size, size);
    ctx.restore();
  }
  const v = u - MISS.coins;
  if (v > 0 && v < 0.5) {
    const px = 19;
    for (let i = 0; i < 5; i++) {
      const w = v - i * 0.025;
      if (w <= 0) continue;
      const hop = calm ? 0 : Math.abs(Math.sin(Math.min(1, w / 0.3) * Math.PI)) * (16 + hash(i) * 14);
      const far = (i - 2) * 13 * (calm ? 1 : easeOutCubic(clamp(w / 0.3, 0, 1)));
      ctx.globalAlpha = full * clamp(w / 0.05, 0, 1) * clamp((0.5 - v) / 0.12, 0, 1);
      ctx.drawImage(coinSprite(), lx - size * 0.1 + far - px / 2, ly + (i % 2) * 4 - hop - px / 2, px, px);
    }
  }
  ctx.globalAlpha = full;
}

function draw(ctx: Ctx, stage: Stage, view: RenderView, dpr: number): void {
  const calm = reducedMotion();
  const time = view.time;
  const p = placeOf(stage);
  const { x, y, R } = p;
  const D = inDisc(R);
  const c = getCrystal(s.id);
  const size = stoneSize(R);
  // all of it has been painted by now, unless the choice was made at once: then the offer never planned these stones
  if (s.on && s.result === null) getReady(view, stage);
  finish();
  const d = view.recut as RecutDialState | null;
  const { result, resultT: u, made } = s;
  const won = result === 'win';
  const missed = result === 'miss';
  const open = calm ? 1 : easeOutCubic(clamp(s.t / 0.25, 0, 1));
  const gone = s.on ? 0 : clamp(s.leaveT / LEAVE, 0, 1);
  const full = Math.min(1, s.t / 0.12) * (1 - gone);
  ctx.save();

  // the bench, the opened shell and the hammer step back, all in one go
  ctx.globalAlpha = VEIL * Math.min(1, s.t / 0.25) * (1 - gone);
  ctx.fillStyle = '#120704';
  ctx.fillRect(0, stage.y - 2, stage.w, stage.h + 4);
  ctx.globalAlpha = full;
  if (won && made >= 3) drawMaster(ctx, p, u, full, calm);
  else if (won) {
    // the lamp's own warmth comes up behind the wheel, and most of it goes again
    const warm = clamp((u - WIN.facet) / 0.2, 0, 1) * (1 - 0.6 * clamp((u - WIN.stamp) / 0.5, 0, 1));
    const wide = R * 1.9;
    ctx.globalAlpha = full * warm * 0.55;
    ctx.drawImage(glowSprite(WARM), x - wide, y - wide, wide * 2, wide * 2);
    ctx.globalAlpha = full;
  }

  // while it cuts, the blade is over the stone and not on its rim
  const cutting = won && !calm && u < HOME;
  // the wheel gives where the blade bites, more for each cut in a row
  if (cutting && u > WIN.bite) {
    const kick = (2 + made * 1.4) * Math.exp(-(u - WIN.bite) * 16) * Math.cos((u - WIN.bite) * 60);
    ctx.translate(-Math.cos(s.angle) * kick, -Math.sin(s.angle) * kick);
  }
  // a touch of recoil on a miss, and nothing else moves
  const nudge = missed && !calm && u < 0.2 ? Math.sin((u / 0.2) * Math.PI) * 2.5 : 0;
  if (open < 1) {
    ctx.translate(x, y);
    ctx.scale(0.86 + 0.14 * open, 0.86 + 0.14 * open);
    ctx.translate(-x, -y);
  }

  // the lap turns while the blade runs, and stops dead with the tap
  ctx.save();
  ctx.translate(x, y);
  if (!calm) ctx.rotate(-(s.t - (result ? u : 0)) * (1.1 + made * 0.4) - (won ? easeInOut(clamp((u - WIN.turn) / 0.3, 0, 1)) * Math.PI : 0));
  ctx.drawImage(lapSprite(D + 1, dpr), -D - 1, -D - 1, D * 2 + 2, D * 2 + 2);
  ctx.restore();
  const half = R + RIM;
  ctx.drawImage(frameSprite(R, dpr), x - half, y - half, half * 2, half * 2);

  if (d) {
    const lit = result === null ? inArc(d.angle, d.windowStart, d.windowSize) : won && u < 0.5;
    ctx.globalAlpha = result === null ? full : full * clamp((won ? 0.7 - u : 0.3 - u) / 0.2, 0, 1);
    if (ctx.globalAlpha > 0) drawGreen(ctx, p, d, time, lit, calm);
    if (won && u < 0.16) {
      // the tap is answered in the same frame
      ctx.globalAlpha = full * (1 - u / 0.16);
      ctx.lineCap = 'round';
      arc(ctx, x, y, R, d.windowStart, d.windowStart + d.windowSize, TRACK * 2 + 14 * (u / 0.16), '#EFFFF4');
    }
    ctx.globalAlpha = full;
    if (result === null) {
      const left = RECUT_TIMEOUT - (d.t ?? 0);
      if (left < 3) arc(ctx, x, y, D - 3, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.001, left / 3), 3, '#FFC53F');
      if (!calm) {
        // the tail: forty degrees of light behind the blade, no longer than it has come
        const sweep = Math.min(TAIL, (d.t ?? 0) * 3);
        const n = 12;
        ctx.lineCap = 'butt';
        for (let i = 0; i < n; i++) {
          const k = 1 - i / n;
          ctx.globalAlpha = full * 0.72 * k * k;
          arc(ctx, x, y, R, d.angle - (sweep * (i + 1)) / n, d.angle - (sweep * i) / n + 0.004, 3 + 13 * k, '#FFF0B4');
        }
        ctx.globalAlpha = full;
      }
    }
    if (!cutting) drawBlade(ctx, p, d.angle, dpr, nudge);
  }

  if (won && !calm) drawRing(ctx, p, u, full);

  // ---- the stone
  const cy = y - D * 0.2 + (calm || result ? 0 : Math.sin(time * 2) * D * 0.012);
  const before = won ? made - 1 : made;
  const grown = clamp((u - WIN.turn) / 0.3, 0, 1);
  const stay = 1 + GROW * before;
  // it swells by 14 % as it turns, and keeps a part of it
  const px = size * (won ? stay + GROW * grown + 0.09 * Math.sin(Math.min(1, grown * 0.9) * Math.PI) * (calm ? 0 : 1) : stay);
  const lift = won ? before + grown : made;
  drawLight(ctx, p, cy, size, c, missed ? made * 0.6 : lift, time, full * (missed ? 1 - 0.35 * clamp(u / 0.3, 0, 1) : 1), calm);
  ctx.globalAlpha = full;
  const picture = missed && u >= MISS.fall ? surfaces.get('chipped') : won && u >= WIN.facet && readyFor < made ? nextStone : cutStone;
  const turn = won && !calm && grown > 0 && grown < 1 ? Math.max(0.06, Math.abs(Math.cos(easeInOut(grown) * Math.PI))) : 1;
  if (picture) {
    ctx.drawImage(picture, x - (px * turn) / 2 + nudge, cy - px / 2, px * turn, px);
    // the new facet lights the whole stone for a moment
    const flash = won ? clamp(1 - Math.abs(u - WIN.facet - 0.03) / (u < WIN.facet + 0.03 ? 0.05 : 0.24), 0, 1) : 0;
    if (flash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = full * flash * 0.6;
      ctx.drawImage(picture, x - (px * turn) / 2, cy - px / 2, px * turn, px);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = full;
    }
  }
  if (won) {
    if (picture && !calm) drawGlint(ctx, picture, x, cy, px, u, full);
    drawCut(ctx, p, cy, size, c, u, full, calm);
    if (cutting && d) {
      const way = bladeWay(u);
      drawBlade(ctx, p, d.angle, dpr, -(R - BLADE_H * 0.3) * way, (cy - y) * way);
    }
  }
  else if (missed) drawCorner(ctx, p, cy, size, c, u, full, calm);
  ctx.globalAlpha = full;

  // points of light on the facets: more of them on a better cut
  const tips = CRYSTAL_TIPS[c.id];
  if (!missed && !calm && (result === null || u > 0.5)) {
    for (let i = 0; i < 1 + made * 2; i++) {
      const g = (time * 0.75 + i * 0.37) % 1.4;
      if (g >= 0.5) continue;
      const spot = tips?.[i % tips.length] ?? [0.34, -0.48];
      const far = 0.42 - (i >= (tips?.length ?? 1) ? 0.2 : 0);
      sparkle(ctx, x + spot[0] * px * far, cy + spot[1] * px * far, D * (0.12 + made * 0.025) * Math.sin((g / 0.5) * Math.PI), GOLD[i % 2]!);
    }
  }

  // ---- what it is worth, at the stone's foot
  const foot = y + D * 0.72;
  const room = D * 1.3;
  const high = Math.min(30, Math.round(D * 0.29));
  if (missed && u >= MISS.kept) {
    const text = line('said', `Kept ${formatNum(s.value)}`, high, room, ['#FFFBEA', '#FFDF8E'], dpr);
    ctx.globalAlpha = full * clamp((u - MISS.kept) / 0.12, 0, 1);
    putLine(ctx, 'said', text, x, foot + (calm ? 0 : 5 * (1 - easeOutCubic(clamp((u - MISS.kept) / 0.2, 0, 1)))));
  } else {
    const k = won ? 1 - (1 - clamp((u - WIN.roll) / (WIN.rolled - WIN.roll), 0, 1)) ** 2 : 0;
    const now = won ? (k >= 1 ? s.value : Math.round(s.inHand + (s.value - s.inHand) * k)) : s.inHand;
    const text = figureFor(now);
    const jump = won && !calm ? (0.24 + 0.07 * made) * Math.sin(clamp((u - WIN.roll) / 0.5, 0, 1) * Math.PI) : 0;
    const fit = Math.min(high, (high * room) / Math.max(1, figuresWidth(text, high)));
    ctx.globalAlpha = full * (missed ? 1 - u / MISS.kept : 1);
    drawFigures(ctx, text, x, foot, fit * (1 + jump));
  }
  ctx.globalAlpha = full;

  // ---- the medal for the cut, struck on the rim
  const st = won ? clamp((u - WIN.stamp) / 0.13, 0, 1) : 0;
  if (st > 0) {
    const size1 = BADGE * (calm ? 1 : 1 + 0.6 * (1 - easeOutBack(st, 1.2)));
    ctx.globalAlpha = full * st;
    ctx.drawImage(badgeSprite(Math.min(3, made), dpr), x + R * 0.71 - size1 / 2, y - R * 0.71 - size1 / 2, size1, size1);
    ctx.globalAlpha = full;
  }

  // ---- the one line under the wheel
  if (result === null || missed) {
    const text = line('ask', `Hit the green: ${formatNum(s.win)}`, p.font, stage.w - 40, ['#EFFFF4', '#8CF0B4'], dpr);
    ctx.globalAlpha = full * (missed ? clamp(1 - u / 0.15, 0, 1) : 1);
    if (ctx.globalAlpha > 0) putLine(ctx, 'ask', text, x, p.caption);
  } else if (u > WIN.stamp) {
    const top = s.best > 0 && s.value > s.best && (made >= 3 || s.paidT >= 0);
    const text = line('said', top ? 'Your best cut yet!' : WORDS[Math.min(WORDS.length, Math.max(1, made)) - 1]!, p.font + 1, stage.w - 40, ['#FFFBE0', '#FFC53F'], dpr);
    ctx.globalAlpha = full * clamp((u - WIN.stamp) / 0.12, 0, 1);
    putLine(ctx, 'said', text, x, p.caption);
  }
  ctx.restore();
}

function close(): void {
  jobs.length = 0;
  if (!s.on) return;
  s.on = false;
  s.leaveT = 0;
}

let lastDpr = 0;

/** Paint for the coming cut, a picture a frame, so that neither the wheel nor its result has anything to paint. */
function getReady(view: RenderView, stage: Stage): void {
  if (!s.id || lastDpr <= 0) return;
  const size = stoneSize(placeOf(stage).R);
  const made = view.recutStage?.made ?? 0;
  // (a picture that comes late paints the stones once more)
  const art = specimenArrived(getCrystal(s.id));
  const key = `${s.id}|${view.geode.id}|${made}|${size}|${lastDpr}|${art}`;
  if (key !== ready) {
    // after a clean cut the stone on show is already painted: only the other one changes
    const next = made > 0 && ready === `${s.id}|${view.geode.id}|${made - 1}|${size}|${lastDpr}|${art}`;
    odd = next && !odd;
    ready = key;
    readyFor = made;
    plan(getCrystal(s.id), size, lastDpr, made, !next);
  }
  if (jobs.length) jobs.shift()!();
}

rehearse('the re-cut wheel', ({ ctx, stage, view }) => {
  const dpr = dprOf(ctx);
  const { R } = placeOf(stage);
  frameSprite(R, dpr);
  lapSprite(inDisc(R) + 1, dpr);
  bladeSprite(dpr);
  badgeSprite(1, dpr);
  const rarity = view.geode.hidden ?? view.geode.rarity;
  if (rarity !== 'EPIC' && rarity !== 'MYTHIC') return;
  // the offer comes while the shell still opens: the lights and slivers of this stone are wanted by then
  const own = getCrystal(view.geode.crystalId).color2;
  splinterSprite(own);
  for (const hue of [own, '#5AC8FF']) glowSprite(hue);
  // the canvases of the stones, so that the offer only paints
  const px = stoneSize(R);
  for (const name of ['stone-a', 'stone-b', 'chipped', 'corner']) if (!surfaces.has(name)) paint(name, px, px, dpr, () => {});
  for (const name of ['ask', 'said']) if (!surfaces.has(name)) paint(name, 1, 1, 1, () => {});
  beamSprite(14, HUES);
  for (const hue of HUES) glowSprite(hue);
  glowSprite(GOLD[0]);
  glowSprite(WARM);
  coinSprite();
});

addLayer({
  handle(e: GameEvent, view) {
    switch (e.type) {
      case 'recut-offer':
        s.id = e.crystalId;
        ready = '';
        bakeGlyphs();
        break;
      case 'recut-start': {
        if (!s.on) {
          s.t = 0;
          dim(ROOM, 250);
        }
        s.on = true;
        s.result = null;
        s.resultT = 9;
        s.paidT = -1;
        s.made = view.recutStage?.made ?? 0;
        s.best = view.recutStage?.best ?? 0;
        s.win = view.recutStage?.win ?? 0;
        s.inHand = view.recutStage?.value ?? 0;
        hush = false;
        break;
      }
      case 'recut-result':
        s.result = e.success ? 'win' : 'miss';
        s.resultT = 0;
        s.angle = view.recut?.angle ?? 0;
        s.value = e.coins;
        if (e.success) s.made = e.cut;
        break;
      case 'payout':
        hush = e.source === 'recut' && s.on && s.result !== null;
        if (hush) s.paidT = 0;
        break;
      case 'spawn':
        close();
        break;
      case 'reset':
        close();
        s.id = '';
        break;
    }
  },
  update(dt, view, stage) {
    if (s.on || s.leaveT < LEAVE) {
      s.t += dt;
      s.resultT += dt;
      if (s.paidT >= 0) s.paidT += dt;
      if (!s.on) s.leaveT += dt;
    }
    // once the find stands still, and again once a clean cut has been shown
    if (view.recutOffer) getReady(view, stage);
  },
  drawFront(ctx, view, stage, layout) {
    lastDpr = layout.dpr;
    if (s.id && (s.on || s.leaveT < LEAVE) && s.t > 0) draw(ctx, stage, view, layout.dpr);
  },
});
