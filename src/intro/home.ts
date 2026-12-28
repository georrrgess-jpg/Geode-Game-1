/**
 * The title a returning player opens on: the place they last worked in, the great geode beating like
 * a heart on its ground, their own hammer leaning against it and their buddies around it. A tap
 * swings that hammer and carries them through the breaking stone into the game.
 */
import { drawBuddy } from '../render/buddyArt';
import { placeLook } from '../render/bgPlace';
import { sprite } from '../render/sprites';
import { drawBurst, drawEruption, drawRock, drawSmith, FISSURE, heartbeat, shadowAt, type Picture } from './cinematic';
import {
  canvasOf, clamp, drawDust, drawRays, easeIn, easeInOut, easeOut, easeSine, glow, hash, lerp, plane, shaft, span, twinkle,
  type Cam, type Ctx, type TitleLayout,
} from './scene';

export interface HomeWho {
  /** The place the player last worked in. */
  tier: number;
  /** Their hammer as they wear it: the skin's picture if there is one, else the hammer's own. */
  skin: string | null;
  hammer: string;
  buddyForm: number;
  buddyCount: number;
}

export interface HomeFrame {
  time: number;
  tilt: { x: number; y: number };
  /** Seconds since the tap that starts the game, or -1. */
  smash: number;
  /** The buddy last touched (0 to 2, or 3 for the smith) and how long ago. */
  poke: { index: number; age: number };
  calm: boolean;
}

interface Actor {
  x: number;
  y: number;
  size: number;
}

export interface Home {
  who: HomeWho;
  /** The scenery with its light and shade, painted once and slid about for depth. */
  back: HTMLCanvasElement;
  pad: number;
  /** Plants and stones at the near edge, left and right, or null until their picture is here. */
  front: { art: HTMLCanvasElement; x: number; y: number; w: number; h: number }[];
  /** The film's picture with its stone moved to where this title has it, for the shared burst. */
  burst: Picture;
  buddies: Actor[];
  hammer: Actor;
  light: string;
}

/** Tap to impact, and tap to the moment the game takes over: the whole way through is as short as ever. */
export const HOME_HIT = 0.17;
export const HOME_HANDOVER = 0.32;
const WIND = 0.075;

/** The scenery picture: its size, the row under its awning, and the row where the near ground begins. */
const PIC = { w: 780, h: 840, top: 114, ground: 604, mark: 172 };
/** The hammer pictures: the foot of the handle and the middle of the head, down the square. */
const FOOT = 0.95;
const HEAD = 0.3;

function paintBack(l: TitleLayout, dpr: number, tier: number, pad: number): HTMLCanvasElement {
  const { w, h, ledgeY, hero, landscape } = l;
  const c = canvasOf((w + pad * 2) * dpr, (h + pad * 2) * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  g.translate(pad, pad);
  const look = placeLook(tier);
  const [W, H] = [w + pad * 2, h + pad * 2];
  const horizon = ledgeY - hero.r * 0.2;
  const img = sprite(`place/${tier}-back`);
  if (img) {
    // the picture covers the screen from under its awning down, with its near ground beneath the stone
    const k = Math.max((horizon + pad) / (PIC.ground - PIC.top), (h + pad - horizon) / (PIC.h - PIC.ground), (W / PIC.w) * 1.01);
    const x = clamp(w * (landscape ? 0.62 : 0.3) - PIC.mark * k, w + pad - PIC.w * k, -pad);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, horizon - PIC.ground * k, PIC.w * k, PIC.h * k);
  } else {
    const sky = g.createLinearGradient(0, -pad, 0, h + pad);
    const at = clamp((horizon + pad) / H, 0.2, 0.9);
    sky.addColorStop(0, look.fallback[0]);
    sky.addColorStop(at * 0.92, look.fallback[1]);
    sky.addColorStop(Math.min(1, at * 1.06), look.fallback[2]);
    sky.addColorStop(1, look.fallback[2]);
    g.fillStyle = sky;
    g.fillRect(-pad, -pad, W, H);
  }
  // the light of the place around the stone, and quiet corners for the words
  g.globalCompositeOperation = 'lighter';
  glow(g, hero.x, hero.y - hero.r * 0.2, hero.r * 2.6, look.light, 0.16);
  glow(g, w * 0.9, -h * 0.04, Math.max(w, h) * 0.42, '255,226,170', 0.2);
  g.globalCompositeOperation = 'source-over';
  const shade = g.createLinearGradient(0, -pad, 0, h + pad);
  shade.addColorStop(0, 'rgba(8,16,34,0.5)');
  shade.addColorStop(0.2, 'rgba(8,16,34,0.16)');
  shade.addColorStop(0.4, 'rgba(8,16,34,0)');
  shade.addColorStop(clamp((ledgeY + hero.r * 0.5) / h, 0.5, 0.95), 'rgba(20,10,8,0)');
  shade.addColorStop(1, 'rgba(20,10,8,0.62)');
  g.fillStyle = shade;
  g.fillRect(-pad, -pad, W, H);
  return c;
}

/** The two ends of the place's front picture, each cut to its own small canvas. */
function paintFront(l: TitleLayout, dpr: number, tier: number): Home['front'] {
  const img = sprite(`place/${tier}-front`);
  if (!img) return [];
  const { w, h, ledgeY, hero, landscape, play } = l;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const cut = Math.round(iw * 0.21);
  const width = landscape ? h * 0.36 : clamp(w * 0.31, 92, 190);
  const height = (width * ih) / cut;
  const foot = landscape ? ledgeY + hero.r * 1.05 : play.y - play.h * 0.34;
  return ([0, 1] as const).map((side) => {
    const art = canvasOf(width * dpr, height * dpr);
    const g = art.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, side ? iw - cut : 0, 0, cut, ih, 0, 0, art.width, art.height);
    // some of these pictures stand on ground of their own: it melts into the place's
    const melt = g.createLinearGradient(0, 0, 0, art.height);
    melt.addColorStop(0.58, 'rgba(0,0,0,1)');
    melt.addColorStop(0.84, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = melt;
    g.fillRect(0, 0, art.width, art.height);
    return { art, x: side ? w - width * 0.72 : -width * 0.28, y: foot - height * 0.62, w: width, h: height };
  });
}

/** `same` is a title already painted at this size: its scenery is kept, only the words are new. */
export function bakeHome(p: Picture, who: HomeWho, same: Home | null): Home {
  const L = p.layout;
  const { hero, ledgeY, w, landscape } = L;
  const R = hero.r;
  const pad = Math.max(16, Math.round(Math.min(w, L.h) * 0.045));
  const right = Math.min(w - R * 0.62, hero.x + R * 1.62);
  const spots: Actor[] = [
    { x: right, y: ledgeY + R * 0.2, size: R * 1.2 },
    { x: Math.max(R * 0.55, hero.x - R * (landscape ? 1.75 : 1.5)), y: ledgeY + R * 0.42, size: R * 0.98 },
    { x: Math.min(w - R * 0.5, hero.x + R * 0.92), y: ledgeY + R * 0.46, size: R * 0.86 },
  ];
  return {
    who, pad,
    back: same?.back ?? paintBack(L, p.dpr, who.tier, pad),
    front: same?.front ?? paintFront(L, p.dpr, who.tier),
    burst: { ...p, layout: { ...L, stage: { x: hero.x, y: hero.y, r: hero.r } } },
    buddies: spots.slice(0, clamp(who.buddyCount, 0, 3)),
    hammer: { x: hero.x - R * 1.42, y: ledgeY + R * 0.16, size: R * 2.25 },
    light: placeLook(who.tier).light,
  };
}

/** What a touch on the title meets: a buddy by number, 3 for the smith, or -1. */
export function homeActorAt(home: Home, x: number, y: number): number {
  for (let i = home.buddies.length - 1; i >= 0; i--) {
    const b = home.buddies[i]!;
    if (Math.abs(x - b.x) < Math.max(24, b.size * 0.42) && y < b.y + 8 && y > b.y - Math.max(48, b.size)) return i;
  }
  return -1;
}

const cam: Cam = { zoom: 1, x: 0, y: 0, roll: 0, shakeX: 0, shakeY: 0 };

/** The worn hammer: at rest it leans on the stone; a tap lifts it and brings it down. */
function drawHammer(ctx: Ctx, home: Home, p: Picture, f: HomeFrame): void {
  const { who, hammer } = home;
  const img = (who.skin ? sprite(`skins/${who.skin}`) : null) ?? sprite(`hammer/${who.hammer}`);
  if (!img) return;
  const { hero } = p.layout;
  const S = hammer.size;
  const R = hero.r;
  // each pose is the foot of the handle and the turn of the shaft
  const lean = 0.36 + (f.calm ? 0 : Math.sin(f.time * 1.3) * 0.006 + heartbeat(f.time) * 0.012);
  const up = { x: hero.x - R * 1.02, y: hero.y - R * 1.2, a: -0.34 };
  const down = { x: hero.x - R * 1.36, y: hero.y - R * 0.98, a: 1.32 };
  let { x, y } = hammer;
  let a = lean;
  let blur = 0;
  if (f.smash >= 0) {
    if (f.smash < WIND) {
      const k = easeOut(f.smash / WIND);
      x = lerp(x, up.x, k);
      y = lerp(y, up.y, k);
      a = lerp(lean, up.a, k);
    } else if (f.smash < HOME_HIT) {
      const k = easeIn((f.smash - WIND) / (HOME_HIT - WIND));
      x = lerp(up.x, down.x, k);
      y = lerp(up.y, down.y, k);
      a = lerp(up.a, down.a, k);
      blur = k;
    } else {
      const k = easeOut(clamp((f.smash - HOME_HIT) / 0.2));
      x = down.x - k * R * 0.5;
      y = down.y - k * R * 0.5;
      a = down.a - k * 0.7;
    }
  } else shadowAt(ctx, x + R * 0.12, y, R * 0.55, 0.55);
  const one = (turn: number, alpha: number): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.globalAlpha *= alpha;
    ctx.drawImage(img, -S / 2, -S * FOOT, S, S);
    ctx.restore();
  };
  if (blur > 0) for (let i = 4; i >= 1; i--) one(a - i * 0.2 * blur, 0.16);
  one(a, 1);
  if (f.smash >= 0 || f.calm) return;
  // light runs over the head now and then
  const k = (f.time * 0.24) % 1;
  if (k < 0.2) {
    const s = Math.sin((k / 0.2) * Math.PI);
    const r = S * (FOOT - HEAD);
    const n = Math.floor(f.time * 0.24);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    twinkle(ctx, x + Math.sin(a) * r + (hash(n) - 0.6) * S * 0.3, y - Math.cos(a) * r + (hash(n + 3) - 0.7) * S * 0.16, S * 0.1 * s, '#FFFFFF', s);
    ctx.restore();
  }
}

/** The stone parted by the blow: both halves of it thrown aside from the light between them. */
function drawParted(ctx: Ctx, p: Picture, time: number, age: number): void {
  const { x, y, r } = p.layout.hero;
  const k = easeOut(clamp(age / 0.24));
  // warm light between the halves, gone again as they part: the bench has to be seen through it, not a white screen
  const light = 1 - 0.6 * k;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y - r * 0.1, r * (1.8 + k * 1.2), '255,196,96', 0.55 * light);
  drawRays(ctx, x, y - r * 0.1, r * (2.4 + k * 2.6), time * 5, 0.6 * light, '255,226,160', 14);
  glow(ctx, x, y - r * 0.1, r * (0.7 + k * 0.5), '255,240,200', 0.6 * light);
  ctx.restore();
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(x + side * r * (0.08 + k * 0.85), y - r * 0.12 * k);
    ctx.rotate(side * k * 0.5);
    ctx.beginPath();
    ctx.moveTo(FISSURE[0]![0] * r, -r * 3);
    for (const [px, py] of FISSURE) ctx.lineTo(px * r, py * r);
    ctx.lineTo(0, r * 3);
    ctx.lineTo(side * r * 4, r * 3);
    ctx.lineTo(side * r * 4, -r * 3);
    ctx.closePath();
    ctx.clip();
    drawRock(ctx, 0, 0, r, time, 1, 0, 0);
    ctx.restore();
  }
}

export function drawHome(ctx: Ctx, p: Picture, home: Home, f: HomeFrame): void {
  const L = p.layout;
  const { w, h, hero, ledgeY, landscape } = L;
  const { time } = f;
  const R = hero.r;
  const hit = f.smash - HOME_HIT;
  const struck = f.smash >= 0 && hit >= 0;
  const beat = f.calm ? 0.35 : heartbeat(time);
  const sway = f.calm ? 0 : 1;

  cam.x = (-f.tilt.x * 9 + Math.sin(time * 0.23) * 4) * sway;
  cam.y = (-f.tilt.y * 6 + Math.cos(time * 0.19) * 3) * sway;
  cam.zoom = 1 + (struck ? 0.05 + easeIn(clamp(hit / 0.3)) * 0.5 : f.smash >= 0 ? easeInOut(clamp(f.smash / HOME_HIT)) * 0.05 : 0);
  const jolt = struck ? 16 * Math.exp(-hit * 7) : 0;
  cam.shakeX = Math.sin(hit * 93) * jolt;
  cam.shakeY = Math.cos(hit * 79) * jolt;

  plane(ctx, cam, 0.6, hero.x, hero.y, () => {
    ctx.drawImage(home.back, -home.pad, -home.pad, w + home.pad * 2, h + home.pad * 2);
    // slow shafts of the place's light, one swelling as another fades
    const reach = landscape ? h * 1.1 : ledgeY + R;
    for (let i = 0; i < 3; i++) {
      const s = 0.5 + 0.5 * Math.sin(time * (0.26 + i * 0.07) + i * 2.1);
      ctx.save();
      ctx.translate(w * (0.96 - i * 0.24) + Math.sin(time * 0.13 + i) * w * 0.04, -h * 0.05);
      ctx.rotate(0.42 - i * 0.05);
      shaft(ctx, 0, 0, reach, w * (landscape ? 0.2 : 0.42) * (0.8 + hash(i) * 0.4), 0.1 + s * 0.24);
      ctx.restore();
    }
  });
  plane(ctx, cam, 0.85, hero.x, hero.y, () => drawDust(ctx, w, h, time, 0.75, 22, false));

  plane(ctx, cam, 1, hero.x, hero.y, () => {
    // each beat of the stone lights the ground and the air around it
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, hero.x, hero.y - R * 0.1, R * (2.1 + beat * 0.5), home.light, 0.1 + beat * 0.3);
    glow(ctx, hero.x, ledgeY, R * (2.4 + beat * 0.4), '255,196,96', 0.16 + beat * 0.34, 0.26);
    drawRays(ctx, hero.x, hero.y - R * 0.35, R * (2.7 + beat * 0.25), time * 0.9, 0.14 + beat * 0.3, home.light, 13);
    ctx.restore();
    shadowAt(ctx, hero.x, hero.y + R * 0.86, R * 1.5, 0.75);
    if (struck) drawParted(ctx, p, time, hit);
    else {
      const pulse = 1 + beat * 0.022;
      ctx.save();
      ctx.translate(hero.x, hero.y + R * 0.84);
      ctx.scale(pulse, pulse);
      ctx.translate(-hero.x, -hero.y - R * 0.84);
      drawRock(ctx, hero.x, hero.y, R, time, clamp(0.35 + beat * 1.1), f.smash >= 0 ? 0.5 : 0, 0);
      ctx.restore();
      // the crystals on its crown catch the light one after another
      const n = Math.floor(time * 1.25);
      const s = Math.sin(((time * 1.25) % 1) * Math.PI) * sway;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const [cx, cy] = CROWN[n % CROWN.length]!;
      glow(ctx, hero.x + cx * R, hero.y + cy * R, R * 0.3 * s, '255,255,255', 0.6 * s);
      twinkle(ctx, hero.x + cx * R, hero.y + cy * R, R * 0.26 * s, '#FFFFFF', s);
      ctx.restore();
    }
    const cheer = f.smash >= 0 ? f.smash : !f.calm && time < 1.4 ? time : null;
    const buddy = (i: number): void => {
      const b = home.buddies[i];
      if (!b) return;
      drawBuddy(ctx, {
        x: b.x, y: b.y, size: b.size, form: home.who.buddyForm, slot: i, time, charge: 0, strikeAge: null,
        pokeAge: f.poke.index === i ? f.poke.age : null, cheerAge: cheer,
      });
    };
    buddy(0);
    if (home.buddies.length === 0) {
      const at = f.poke.index === 3 && f.poke.age < 0.7 ? Math.sin((f.poke.age / 0.7) * Math.PI) : 0;
      const x = Math.min(w - R * 0.6, hero.x + R * 1.6);
      const y = ledgeY + R * 0.24;
      shadowAt(ctx, x, y, R * 0.5, 0.55);
      drawSmith(ctx, cheer !== null || at > 0 ? 'cheer' : time % 2.7 < 0.14 && !f.calm ? 'blink' : 'stand', x, y - at * R * 0.3, R * 1.75);
    }
    drawHammer(ctx, home, p, f);
    for (const s of home.front) ctx.drawImage(s.art, s.x, s.y, s.w, s.h);
    buddy(1);
    buddy(2);
    if (struck) {
      drawEruption(ctx, home.burst, hit * 2.3);
      drawBurst(ctx, home.burst, hit * 1.3);
    }
  });

  plane(ctx, cam, 1.7, hero.x, hero.y, () => drawDust(ctx, w, h, time, 0.8, 12, true));

  // the words: on a soft pool of evening so that they read on any sky
  const { logo } = L;
  const lx = logo.x + f.tilt.x * 4 * sway;
  const ly = logo.y + Math.sin(time * 1.15) * 3 * sway;
  const out = f.smash < 0 ? 0 : easeSine(clamp(f.smash / 0.3));
  if (out >= 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - out;
  glow(ctx, lx, ly + p.logo.w * 0.02, p.logo.w * 0.66, '8,18,36', 0.5, 0.52);
  // a slow golden sweep, with the letters' crystals flashing in turn between
  p.logo.draw(ctx, lx, ly - out * h * 0.06, f.calm ? 0 : span(time % 5.2, 0.5, 2.3), time, f.calm ? -1 : time);
  ctx.restore();
}

/** Tips of the crystals on the great geode, in radii from its middle. */
const CROWN: ReadonlyArray<readonly [number, number]> = [
  [0.02, -1.16], [0.34, -0.98], [0.6, -0.78], [1.06, 0.3], [-0.98, 0.26], [-0.62, -0.72], [-0.3, -0.98],
];
