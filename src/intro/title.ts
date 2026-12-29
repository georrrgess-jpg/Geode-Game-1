/**
 * The title: the player's own workshop. The place they work in lies beyond the open window, their best
 * crystals stand on the shelf, and their hammer leans on the stone that waits on the bench. A new
 * player's title is the same room with the smith, his wooden mallet and the first plain stone in it.
 */
import { buddyModule } from '../buddy/cast';
import { buddyStands, drawBuddyModule, type BuddyShow } from '../buddy/draw';
import { masteryLook } from '../buddy/stage';
import { drawBuddy } from '../render/buddyArt';
import { sprite } from '../render/sprites';
import type { Logo } from './logo';
import { atX, atY, cupX, CUPS, drawBench, drawFar, HEART_CUP, MID, NEAR, shadowAt, type Room, type RoomLook } from './room';
import { canvasOf, clamp, drawRays, easeIn, easeInOut, easeOut, easeOutBack, glow, hash, lerp, put, span, twinkle, type Ctx } from './scene';

// ---------- Layout ----------

export interface TitleLayout {
  w: number;
  h: number;
  landscape: boolean;
  /** Centre of the logo's letters; `w` is the width of its picture. */
  logo: { x: number; y: number; w: number };
  play: { x: number; y: number; w: number; h: number };
  /** The stone on its pad: middle of its foot, and its width. */
  rock: { x: number; y: number; w: number };
  hammer: { x: number; y: number; size: number };
  buddy: { x: number; y: number; size: number };
  chest: { x: number; y: number; size: number };
}

/** The letters fill this much of the logo's picture: from its middle up, and down. */
const LOGO_UP = 0.262;
const LOGO_DOWN = 0.222;
/** The lower edge of the logo over the shelf; beside it, on a wide screen, there is only the edge of the screen. */
export const logoFoot = (l: TitleLayout): number => (l.landscape ? -8 : l.logo.y + l.logo.w * LOGO_DOWN);

export function titleLayout(r: Room): TitleLayout {
  const { w, h, unit: U } = r;
  const landscape = w > h * 1.1;
  const cx = atX(r, r.shape.pad[0]);
  const foot = atY(r, r.shape.pad[1]);
  const big = landscape ? 1.2 : 1;
  const rock = { x: cx, y: foot + U * 0.22, w: U * 2.45 * big };
  const right = Math.min(w - U * 0.42, cx + U * 1.38 * big);
  const at = {
    rock,
    hammer: { x: Math.max(U * 0.36, cx - U * 1.42 * big), y: foot + U * 0.26, size: U * 2.55 * big },
    buddy: { x: right, y: foot + U * 0.1, size: U * 1.3 * big },
    chest: { x: Math.min(w - U * 0.36, cx + U * 1.98 * big), y: foot + U * 0.3, size: U * 0.8 * big },
  };
  if (landscape) {
    const x = Math.min(w * 0.29, atX(r, r.shape.hole[0]) * 0.5);
    const lw = Math.min(w * 0.46, h * 0.98, (x - 10) * 2, 620);
    return { w, h, landscape, ...at, logo: { x, y: Math.max(h * 0.32, lw * LOGO_UP + 14), w: lw }, play: { x, y: Math.min(h * 0.78, h - 104), w: Math.min(300, x * 1.8), h: 76 } };
  }
  // the great crystal stands on the shelf right under it, and wants its own air
  const lw = Math.min(w * 0.86, 560, (h * (h < 600 ? 0.178 : 0.192)) / (LOGO_UP + LOGO_DOWN));
  return {
    w, h, landscape, ...at,
    logo: { x: w / 2, y: Math.max(h * 0.016, 10) + lw * LOGO_UP, w: lw },
    play: { x: w / 2, y: Math.max(h * 0.79, rock.y + 54), w: Math.min(300, w - 40), h: 76 },
  };
}

// ---------- What stands in it ----------

export interface TitleWho {
  tier: number;
  /** The worn skin, or null, and the hammer under it. */
  skin: string | null;
  hammer: string;
  lead: string | null;
  buddyForm: number;
  buddyCount: number;
  /** The lead's mastery step: what he wears. */
  leadStep?: number;
  /** Ids of up to five crystals, the best first. */
  best: readonly string[];
  chest: boolean;
}

/** The pictures the title draws, for keep() and release(). */
export function titlePictures(who: TitleWho): string[] {
  return ['intro/title_', `place/${who.tier}-back`, ...who.best.map((id) => `crystal/${id}`)];
}

/** What stands in each cup of the shelf. */
export const shelfOf = (who: TitleWho): (string | null)[] =>
  Array.from({ length: CUPS }, (_, i) => {
    if (i === HEART_CUP) return 'intro/title_heart';
    const best = who.best[i < HEART_CUP ? i : i - 1];
    return best ? `crystal/${best}` : null;
  });

/** A skin's still if it has one, then its old picture, then the hammer itself. */
const hammerPicture = (who: TitleWho): HTMLImageElement | null =>
  (who.skin ? sprite(`skins/stills_${who.skin}`) ?? sprite(`skins/${who.skin}`) : null) ?? sprite(`hammer/${who.hammer}`);

/** The things on the title that answer a tap. */
export type Touched = 'none' | 'rock' | 'hammer' | 'buddy' | 'chest' | 'lamp' | 'window' | 'cup';

export interface Poke {
  what: Touched;
  cup: number;
  age: number;
}

export function touchedAt(r: Room, l: TitleLayout, who: TitleWho, x: number, y: number): { what: Touched; cup: number } {
  const inside = (cx: number, foot: number, w: number, h: number): boolean => Math.abs(x - cx) < Math.max(22, w / 2) && y < foot + 6 && y > foot - Math.max(44, h);
  const hit = (what: Touched, cup = -1): { what: Touched; cup: number } => ({ what, cup });
  if (who.chest && inside(l.chest.x, l.chest.y, l.chest.size, l.chest.size)) return hit('chest');
  if (inside(l.buddy.x, l.buddy.y, l.buddy.size * 0.8, l.buddy.size)) return hit('buddy');
  if (inside(l.hammer.x + l.hammer.size * 0.16, l.hammer.y, l.hammer.size * 0.5, l.hammer.size * 0.9) && x < l.rock.x - l.rock.w * 0.3) return hit('hammer');
  if (inside(l.rock.x, l.rock.y, l.rock.w * 0.9, l.rock.w * 0.75)) return hit('rock');
  const { shape } = r;
  const shelf = atY(r, shape.cups[2]);
  if (Math.abs(y - (shelf - r.unit * 0.3)) < Math.max(22, r.unit * 0.42)) {
    for (let i = 0; i < CUPS; i++) if (Math.abs(x - cupX(r, i)) < r.unit * 0.34) return hit('cup', i);
  }
  if (Math.hypot(x - atX(r, shape.lamp[0]), y - atY(r, shape.lamp[1])) < Math.max(26, r.unit * 0.5)) return hit('lamp');
  const [a, t, b, d] = shape.hole;
  if (x > atX(r, a) && x < atX(r, b) && y > atY(r, t) && y < atY(r, d)) return hit('window');
  return hit('none');
}

// ---------- Drawing ----------

export const PLAY_HIT = 0.17;
const WIND = 0.075;

export interface TitleFrame extends RoomLook {
  poke: Poke;
  /** Seconds since Play, or -1. At PLAY_HIT the stone gives. */
  smash: number;
  /** After the film: seconds since the crystal began to settle; the shelf, the stone and the mallet arrive. 99 otherwise. */
  arrive: number;
  /** The logo is here (0 while the film still brings it). */
  logo: number;
}

const show: BuddyShow = {};

export function drawTitle(ctx: Ctx, r: Room, l: TitleLayout, who: TitleWho, logo: Logo | null, shelf: (string | null)[], f: TitleFrame): void {
  const { time, calm } = f;
  const rung = (what: Touched): number => (f.poke.what === what && f.poke.age < 0.8 ? f.poke.age / 0.8 : -1);
  const wave = (k: number): number => (k < 0 ? 0 : Math.sin(k * Math.PI * 5) * (1 - k) ** 2);
  // Play: the camera leans into the stone
  const dive = f.smash < 0 || calm ? 0 : easeIn(clamp(f.smash / PLAY_HIT)) * 0.3;
  ctx.save();
  if (dive > 0) {
    const y = l.rock.y - l.rock.w * 0.34;
    ctx.translate(l.rock.x, y);
    ctx.scale(1 + dive, 1 + dive);
    ctx.translate(-l.rock.x, -y);
  }
  // at rest the camera drifts towards the stone and back, too slowly to be caught at it
  if (!calm && !f.lean) {
    const near = 1 + 0.02 * (0.5 - 0.5 * Math.cos(time * 0.42)) * clamp(f.arrive - 1);
    ctx.translate(l.rock.x, l.rock.y);
    ctx.scale(near, near);
    ctx.translate(-l.rock.x, -l.rock.y);
  }
  drawFar(ctx, r, f, shelf, (i) => (f.poke.what === 'cup' && f.poke.cup === i && f.poke.age < 0.6 ? 1 - f.poke.age / 0.6 : 0));
  const lamp = rung('lamp');
  if (lamp >= 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, atX(r, r.shape.lamp[0]) + f.tilt.x * MID, atY(r, r.shape.lamp[1]), r.unit * 1.1, '255,226,170', 0.6 * (1 - lamp));
    ctx.restore();
  }
  drawBench(ctx, r, f);

  ctx.translate(f.tilt.x * NEAR, f.tilt.y * NEAR * 0.6 + f.rattle);
  const come = easeOut(span(f.arrive, 0.25, 0.85));
  // his place beside the stone: the lead buddy, or the smith before there is one
  const cheer = f.smash >= 0 ? f.smash : f.arrive > 1 && f.arrive < 1.9 ? f.arrive - 1 : null;
  if (who.lead !== null || who.buddyCount > 0) drawLead(ctx, l, who, f, rung('buddy'), cheer);
  else drawKeeper(ctx, l, f, rung('buddy'));

  // the stone
  const rockArt = sprite(`geode/${who.tier}-common`) ?? sprite('geode/1-common');
  const rx = lerp(l.w + l.rock.w, l.rock.x, come);
  shadowAt(ctx, rx, l.rock.y - r.unit * 0.12, l.rock.w * 0.62, 0.75);
  if (rockArt) {
    const size = l.rock.w / 0.787;
    const jolt = wave(rung('rock'));
    const breathe = calm ? 0 : Math.sin(time * 1.6) * 0.006;
    ctx.save();
    // it rolls in on its own round side, and comes to rest upright
    ctx.translate(rx, l.rock.y - l.rock.w * 0.3);
    ctx.rotate((1 - come) * 5.2 + jolt * 0.05);
    ctx.translate(0, l.rock.w * 0.3);
    ctx.scale(1 - breathe, 1 + breathe);
    ctx.drawImage(rockArt, -size * 0.519, -size * 0.947, size, size);
    ctx.restore();
    if (come >= 1 && !calm && !f.lean && f.smash < 0) {
      // a lamp is led slowly over the stone: its light wanders from one flank to the other, a small hot spot ahead of it
      const way = time * 0.75;
      const px = l.rock.x + Math.sin(way) * l.rock.w * 0.2;
      const py = l.rock.y - l.rock.w * (0.42 + Math.cos(way * 2) * 0.07);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, px, py, l.rock.w * 0.27, '255,226,170', 0.5);
      glow(ctx, px + Math.cos(way) * l.rock.w * 0.05, py - l.rock.w * 0.05, l.rock.w * 0.12, '255,248,226', 0.45);
      ctx.restore();
    }
    if (come >= 1 && !calm) {
      const n = Math.floor(time * 0.55);
      const k = (time * 0.55) % 1;
      if (k < 0.3) {
        const s = Math.sin((k / 0.3) * Math.PI);
        twinkle(ctx, l.rock.x + (hash(n) - 0.5) * l.rock.w * 0.6, l.rock.y - l.rock.w * (0.3 + hash(n + 4) * 0.35), l.rock.w * 0.09 * s, '#FFFFFF', s);
      }
    }
  }
  if (who.chest) drawChest(ctx, l, f, rung('chest'));
  drawHammer(ctx, r, l, who, f, wave(rung('hammer')));
  drawMotes(ctx, l, f);
  ctx.restore();

  if (!logo || f.logo <= 0) return;
  const out = f.smash < 0 ? 0 : clamp(f.smash / 0.15);
  if (out >= 1) return;
  const float = calm ? 0 : Math.sin(time * 1.1) * 2.5;
  const before = ctx.globalAlpha;
  ctx.globalAlpha = before * (1 - out) * f.logo;
  if (!calm && !f.lean) {
    // warm light behind the words, breathing with the button
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(l.logo.x, l.logo.y);
    ctx.scale(1, 0.55);
    glow(ctx, 0, 0, logo.w * 0.6, '255,190,90', 0.34 + 0.14 * Math.sin(time * 1.2));
    ctx.restore();
  }
  logo.draw(ctx, l.logo.x + f.tilt.x * 5, l.logo.y + float - out * l.h * 0.05, calm || f.lean ? 0 : span(time % 4.4, 0.5, 2), time, calm ? -1 : time);
  ctx.globalAlpha = before;
}

/** The smith's box: his feet, down the picture. */
const FEET = 0.915;

export function drawSmith(ctx: Ctx, pose: 'stand' | 'blink' | 'cheer', x: number, y: number, size: number, lean = 0): void {
  const img = sprite(`intro/title_smith-${pose}`);
  if (!img) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.drawImage(img, -size / 2, -size * FEET, size, size);
  ctx.restore();
}

function drawKeeper(ctx: Ctx, l: TitleLayout, f: TitleFrame, hop: number): void {
  const size = l.buddy.size * 1.3;
  const offering = f.arrive > 0.35 && f.arrive < 1.15;
  const lift = hop >= 0 ? Math.sin(Math.min(1, hop * 1.4) * Math.PI) * size * 0.16 : 0;
  shadowAt(ctx, l.buddy.x, l.buddy.y, size * 0.28, 0.6);
  const pose = offering || hop >= 0 || f.smash >= 0 ? 'cheer' : f.time % 2.7 < 0.14 && !f.calm ? 'blink' : 'stand';
  drawSmith(ctx, pose, l.buddy.x, l.buddy.y - lift, size, f.calm ? 0 : Math.sin(f.time * 1.4) * 0.012);
}

/**
 * The buddy's pictures are cut to size when they are first drawn: do that for every pose before anyone taps.
 * While the camera dives his size changes with every frame, so then one picture of him, glad, is stretched instead.
 */
let glad: HTMLCanvasElement | null = null;
export function warmLead(ctx: Ctx, l: TitleLayout, who: TitleWho): void {
  const module = who.lead ? buddyModule(who.lead) : undefined;
  if ((who.lead === null && !who.buddyCount) || (module && buddyStands(module))) return;
  const { x, y, size } = l.buddy;
  const base = { x, y, size, form: who.buddyForm, slot: 1, charge: 0, strikeAge: null };
  ctx.save();
  ctx.globalAlpha = 0;
  for (let i = 0; i < 12; i++) drawBuddy(ctx, { ...base, time: i * 0.3, pokeAge: null, cheerAge: null });
  for (let i = 0; i < 6; i++) drawBuddy(ctx, { ...base, time: 0, pokeAge: i * 0.14, cheerAge: null });
  ctx.restore();
  const k = GLAD.dense;
  glad = canvasOf(size * GLAD.w * k, size * GLAD.h * k);
  const c = glad.getContext('2d')!;
  c.scale(k, k);
  drawBuddy(c, { ...base, x: (size * GLAD.w) / 2, y: size * GLAD.foot, time: 0, pokeAge: null, cheerAge: 0.2 });
}
/** That picture, in sizes of the buddy: room for his arms and his hop. */
const GLAD = { w: 2.2, h: 2.4, foot: 2, dense: 2 };

function drawLead(ctx: Ctx, l: TitleLayout, who: TitleWho, f: TitleFrame, hop: number, cheer: number | null): void {
  const { x, y, size } = l.buddy;
  const module = who.lead ? buddyModule(who.lead) : undefined;
  show.still = f.calm;
  show.glow = 0.9;
  masteryLook(who.leadStep ?? 0, show);
  if (module && buddyStands(module)) {
    shadowAt(ctx, x, y, size * 0.4, 0.6);
    const s = (size * module.size) / 100;
    const k = hop >= 0 ? Math.sin(hop * Math.PI) : cheer !== null ? clamp(cheer * 6) : 0;
    const blink = f.time % 3.1 < 0.13 && !f.calm;
    ctx.save();
    ctx.translate(x, y - k * size * 0.12);
    ctx.scale(-s, s); // it looks at the stone
    drawBuddyModule(ctx, module, k > 0 ? 'cheer' : blink ? 'blink' : 'idle', 'idle', k > 0 ? k : 1, f.time, show);
    ctx.restore();
    return;
  }
  if (f.smash >= 0 && glad) {
    ctx.drawImage(glad, x - (size * GLAD.w) / 2, y - size * GLAD.foot, size * GLAD.w, size * GLAD.h);
    return;
  }
  drawBuddy(ctx, {
    x, y, size, form: who.buddyForm, slot: 1, time: f.time, charge: 0, strikeAge: null,
    pokeAge: hop >= 0 ? hop * 0.8 : null, cheerAge: cheer,
  });
}

function drawChest(ctx: Ctx, l: TitleLayout, f: TitleFrame, poke: number): void {
  // it cannot keep still: every few seconds the lid knocks
  const k = f.calm ? 1 : (f.time * 0.3) % 1;
  const knock = poke >= 0 ? Math.abs(Math.sin(poke * 12)) * (1 - poke) : k < 0.16 ? Math.abs(Math.sin(k * 40)) * (1 - k / 0.16) : 0;
  const { x, y, size } = l.chest;
  const img = (knock > 0.45 ? sprite('chest/ajar') : null) ?? sprite('chest/closed');
  shadowAt(ctx, x, y - size * 0.02, size * 0.5, 0.65);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y - size * 0.4, size * 0.8, '255,196,96', 0.24 + knock * 0.3);
  ctx.restore();
  put(ctx, img, x, y - size * 0.44 - knock * size * 0.07, size, size, Math.sin(f.time * 40) * 0.03 * knock);
}

/** At rest the hammer leans on the stone. Play lifts it and brings it down; after the film the smith throws it over. */
function drawHammer(ctx: Ctx, r: Room, l: TitleLayout, who: TitleWho, f: TitleFrame, ring: number): void {
  const img = hammerPicture(who);
  if (!img) return;
  const { size: S } = l.hammer;
  const { rock } = l;
  const lean = 0.34 + ring * 0.09 + (f.calm ? 0 : Math.sin(f.time * 1.2) * 0.005);
  let { x, y } = l.hammer;
  let a = lean;
  let ghosts = 0;
  let size = S;
  if (f.smash >= 0) {
    // the foot of the handle and its turn, drawn back and at the stone
    const back = { x: rock.x - rock.w * 0.62, y: rock.y - rock.w * 0.5, a: -0.36 };
    const down = { x: rock.x - rock.w * 0.8, y: rock.y - rock.w * 0.56, a: 1.16 };
    if (f.smash < WIND) {
      const k = easeOut(f.smash / WIND);
      x = lerp(x, back.x, k);
      y = lerp(y, back.y, k);
      a = lerp(lean, back.a, k);
    } else {
      const k = easeIn(clamp((f.smash - WIND) / (PLAY_HIT - WIND)));
      x = lerp(back.x, down.x, k);
      y = lerp(back.y, down.y, k);
      a = lerp(back.a, down.a, k);
      ghosts = k;
    }
  } else if (f.arrive < 1.3) {
    if (f.arrive < 0.45) return;
    // out of the smith's hands, once round, and down beside the stone
    const k = easeInOut(span(f.arrive, 0.6, 1.25));
    size = S * lerp(0.6, 1, k);
    x = lerp(l.buddy.x - S * 0.02, x, k);
    y = lerp(l.buddy.y - l.buddy.size * 0.9, y, k) - Math.sin(k * Math.PI) * r.unit * 1.5;
    a = lerp(0.2, lean - Math.PI * 2, k);
  }
  if (f.smash < 0 && f.arrive >= 1.2) shadowAt(ctx, x + S * 0.05, y - S * 0.02, S * 0.2, 0.6);
  const one = (turn: number, alpha: number): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.globalAlpha *= alpha;
    ctx.drawImage(img, -size / 2, -size * 0.93, size, size);
    ctx.restore();
  };
  if (ghosts > 0) for (let i = f.lean ? 1 : 3; i >= 1; i--) one(a - i * 0.24 * ghosts, 0.18);
  one(a, 1);
  if (f.smash >= 0 || f.calm) return;
  const k = (f.time * 0.21) % 1;
  if (k > 0.16 && ring === 0) return;
  const s = ring !== 0 ? Math.abs(ring) : Math.sin((k / 0.16) * Math.PI);
  twinkle(ctx, x + Math.sin(a) * S * 0.68, y - Math.cos(a) * S * 0.7, S * 0.09 * s, '#FFFFFF', s);
}

/** Sawdust in the lamplight: ten specks. */
function drawMotes(ctx: Ctx, l: TitleLayout, f: TitleFrame): void {
  if (f.calm || f.lean) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 10; i++) {
    const t = (f.time * (0.03 + hash(i) * 0.03) + hash(i + 9)) % 1;
    const x = l.w * (hash(i + 2) + Math.sin(f.time * 0.3 + i) * 0.03);
    const y = l.h * (0.3 + hash(i + 5) * 0.45 - t * 0.16);
    glow(ctx, x, y, 2 + hash(i + 7) * 3, '255,214,140', Math.sin(t * Math.PI) * 0.7);
  }
  ctx.restore();
}

/** Drawn over the last picture of the title as the stone gives: the light in its seam. */
export function drawGiving(ctx: Ctx, l: TitleLayout, time: number): void {
  const y = l.rock.y - l.rock.w * 0.36;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawRays(ctx, l.rock.x, y, l.rock.w * 0.8, time * 4, 0.5);
  glow(ctx, l.rock.x, y, l.rock.w * 0.42, '255,226,170', 0.8);
  ctx.restore();
}

export const settleIn = (k: number): number => easeOutBack(clamp(k), 1.2);
