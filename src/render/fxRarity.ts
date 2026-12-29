/**
 * What makes each rank's break its own event: the colour the whole room turns, and the ceremony of a
 * Mythic: a dark room, three heartbeats, one frame of nothing but outlines, then a column of light and a
 * ring of stars that stays. Everything is a function of the split's age; pictures are painted once.
 */
import type { Stage } from '../shared/layout';
import { FLIGHT_TIME } from '../game/find';
import { INK, RARITY_COLOR } from '../shared/theme';
import type { GeodeDrawOptions } from '../shared/types';
import { clamp, easeInCubic, easeOutBack, easeOutCubic, hash, starPath, TAU, type Ctx } from './fxMath';
import { beatOf, flown, TWIN_LATE, twinApart, twinSize, type FindPainter, type Reveal } from './fxReveal';
import { glowSprite } from './fxSprites';
import { flipped } from './geodeRenderer';
import { BOX_TOP, BOX_W, BOX_X, shardSprite, SHARDS, shellName } from './geodeSprites';
import { FLOOR } from './geodeShell';
import { makeCanvas, remember } from './geodeUtil';
import { sprite as art } from './sprites';

export type Grade = 'COMMON' | 'RARE' | 'EPIC' | 'MYTHIC' | 'GOLDEN';
/** The rooms a find may turn the stage into. */
export type RoomKind = Exclude<Grade, 'COMMON'> | 'RADIANT' | 'TWIN';

export const gradeOf = (r: Reveal): Grade => (r.golden || r.radiant ? 'GOLDEN' : r.rarity);
export const roomOf = (r: Reveal): RoomKind | null => {
  if (r.radiant) return 'RADIANT';
  const grade = gradeOf(r);
  if (r.twin && (grade === 'COMMON' || grade === 'RARE')) return 'TWIN';
  return grade === 'COMMON' ? null : grade;
};

const sprites = new Map<string, HTMLCanvasElement>();

function sprite(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let s = sprites.get(key);
  if (!s) {
    s = makeCanvas(w, h);
    paint(s.getContext('2d')!);
    sprites.set(key, s);
  }
  return s;
}

interface Room {
  stops: ReadonlyArray<readonly [number, string]>;
  /** Rays baked into it. Only a Rare and an Epic have them: the great finds each bring a light of their own. */
  rays: number;
  ray: readonly string[];
  strength: number;
}

const ROOMS: Record<RoomKind, Room> = {
  RARE: {
    stops: [[0, 'rgba(90,200,255,0.05)'], [0.2, 'rgba(30,120,215,0.42)'], [0.5, 'rgba(8,42,112,0.92)'], [1, 'rgba(3,14,52,1)']],
    rays: 8, ray: ['110,205,255'], strength: 0.2,
  },
  EPIC: {
    // deep navy: the rays are the crystal's own colour (see roomSprite)
    stops: [[0, 'rgba(120,160,230,0.1)'], [0.2, 'rgba(26,52,112,0.66)'], [0.5, 'rgba(8,20,56,0.95)'], [1, 'rgba(3,8,28,1)']],
    rays: 12, ray: [], strength: 0.5,
  },
  MYTHIC: {
    // embers in the dark: the column and the stars are the light
    stops: [[0, 'rgba(150,62,10,0.6)'], [0.1, 'rgba(110,34,8,0.84)'], [0.22, 'rgba(48,12,8,0.97)'], [0.4, 'rgba(18,5,6,1)'], [1, 'rgba(8,2,4,1)']],
    rays: 0, ray: [], strength: 0,
  },
  GOLDEN: {
    // the light of a forge, low and warm
    stops: [[0, 'rgba(255,186,64,0.75)'], [0.13, 'rgba(222,124,14,0.82)'], [0.3, 'rgba(128,58,4,0.95)'], [0.6, 'rgba(56,24,4,1)'], [1, 'rgba(34,14,3,1)']],
    rays: 0, ray: [], strength: 0,
  },
  RADIANT: {
    // the blue hour, so that every colour of the prism shows
    stops: [[0, 'rgba(70,150,200,0.4)'], [0.14, 'rgba(26,84,130,0.74)'], [0.32, 'rgba(10,40,78,0.95)'], [0.55, 'rgba(5,18,44,1)'], [1, 'rgba(3,10,28,1)']],
    rays: 0, ray: [], strength: 0,
  },
  TWIN: {
    stops: [[0, 'rgba(46,28,19,0.93)'], [0.3, 'rgba(26,15,11,0.98)'], [1, 'rgba(16,8,6,1)']],
    rays: 0, ray: [], strength: 0,
  },
};

/** How strongly the room takes the find's colour: a clear step for every rank. */
export const ROOM_ALPHA: Record<RoomKind, number> = { RARE: 0.74, EPIC: 0.84, MYTHIC: 0.96, GOLDEN: 0.84, RADIANT: 0.92, TWIN: 0.93 };

/** The room for a rank: coloured night, with its own fan of rays baked in where it has one (one blit for both). */
export function roomSprite(kind: RoomKind, own: string): HTMLCanvasElement {
  const n = parseInt(own.slice(1), 16);
  const light = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
  return sprite(kind === 'EPIC' ? `room-${kind}-${own}` : `room-${kind}`, 256, 256, (c) => {
    const room = ROOMS[kind];
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [at, col] of room.stops) g.addColorStop(at, col);
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < room.rays; i++) {
      const col = room.ray[i % room.ray.length] ?? light;
      const fan = c.createRadialGradient(128, 128, 10, 128, 128, 120);
      fan.addColorStop(0, `rgba(${col},${room.strength})`);
      fan.addColorStop(0.55, `rgba(${col},${room.strength * 0.55})`);
      fan.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = fan;
      const a = (i / room.rays) * TAU;
      const half = (Math.PI / room.rays) * (i % 2 ? 0.34 : 0.56);
      c.beginPath();
      c.moveTo(128, 128);
      c.arc(128, 128, 126, a - half, a + half);
      c.closePath();
      c.fill();
    }
  });
}

// ---------- the waiting rock's own pose ----------

/** Puts the origin where the shell's pictures have theirs: the rock's middle, leaning and mirrored as it stands. */
export function onRock(ctx: Ctx, o: GeodeDrawOptions): void {
  const k = o.look?.scale ?? 1;
  ctx.translate(o.x, o.y);
  ctx.rotate(o.look?.tilt ?? 0);
  ctx.scale(flipped(o) ? -k : k, k);
}

/** The picture of this rock's shell, and a key for whatever is painted from it. */
export function shellOf(o: GeodeDrawOptions): { img: HTMLImageElement | null; key: string } {
  const key = shellName(o.tier, o.rarity ?? o.teaser ?? 'COMMON', o.golden ?? false);
  return { img: art(key), key };
}

/** Fill the canvas of a shell picture with the shape of the stone: the art, or a plain round one until it is there. */
export function stampShell(c: Ctx, img: HTMLImageElement | null, size: number): void {
  if (img) c.drawImage(img, 0, 0, size, size);
  else {
    const k = size / BOX_W;
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.ellipse(BOX_X * k, BOX_TOP * k, k * 0.95, k * FLOOR, 0, 0, TAU);
    c.fill();
  }
}

// ---------- Mythic ----------

/** Milliseconds from the impact. */
const HEARTS = [330, 490, 650] as const;
const DARK_FOR = 250;
const TURN = 0.9;
/** The word begins once the crystal has shown its first face. */
export const MYTHIC_WORD = 0.42;

/** 0 to 1: how hard the heart in the rock beats now. Each beat goes deeper. */
export function heart(ms: number): number {
  let k = 0;
  for (let i = 0; i < 3; i++) {
    const t = ms - HEARTS[i]!;
    if (t > 0) k = Math.max(k, (0.5 + i * 0.25) * Math.exp(-t / 85) * clamp(t / 25, 0, 1));
  }
  return k;
}

/** How far round a Mythic has turned, as the width of its picture: 1 facing us, negative from behind. */
export const mythicTurn = (u: number): number => {
  const k = clamp(u / TURN, 0, 1);
  const c = Math.cos(TAU * (1 - (1 - k) ** 2.2));
  // a stone has thickness: it is never a line
  return Math.abs(c) < 0.16 ? (c < 0 ? -0.16 : 0.16) : c;
};

/** The column of light, soft at its edges and with a slim heart. */
const columnSprite = (): HTMLCanvasElement => sprite('column', 96, 128, (c) => {
  for (let y = 0; y < 128; y += 2) {
    // open at the top, gathered at the foot
    const g = c.createLinearGradient(0, 0, 96, 0);
    const a = Math.min(1, (128 - y) / 26);
    g.addColorStop(0, 'rgba(255,140,20,0)');
    g.addColorStop(0.24, `rgba(255,160,36,${0.26 * a})`);
    g.addColorStop(0.42, `rgba(255,206,96,${0.62 * a})`);
    g.addColorStop(0.5, `rgba(255,248,220,${0.95 * a})`);
    g.addColorStop(0.58, `rgba(255,206,96,${0.62 * a})`);
    g.addColorStop(0.76, `rgba(255,160,36,${0.26 * a})`);
    g.addColorStop(1, 'rgba(255,140,20,0)');
    c.fillStyle = g;
    c.fillRect(0, y, 96, 2);
  }
});

/** One cut star of the ring. */
const starSprite = (pale: boolean): HTMLCanvasElement => sprite(`ring-star-${pale}`, 64, 64, (c) => {
  c.lineJoin = 'round';
  const star = (r: number, inner: number, fill: string): void => {
    c.beginPath();
    starPath(c, 32, 33, r, inner, 5, -Math.PI / 2);
    c.fillStyle = fill;
    c.fill();
  };
  c.beginPath();
  starPath(c, 32, 33, 26, 12.5, 5, -Math.PI / 2);
  c.strokeStyle = INK;
  c.lineWidth = 9;
  c.stroke();
  star(26, 12.5, pale ? '#FFF6D2' : '#FFC02A');
  // each point has a lit side and a shaded one
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 5;
    c.beginPath();
    c.moveTo(32, 33);
    c.lineTo(32 + Math.cos(a) * 26, 33 + Math.sin(a) * 26);
    c.lineTo(32 + Math.cos(a + Math.PI / 5) * 12.5, 33 + Math.sin(a + Math.PI / 5) * 12.5);
    c.closePath();
    c.fillStyle = pale ? 'rgba(232,150,30,0.55)' : 'rgba(168,74,4,0.6)';
    c.fill();
  }
  star(8, 4, '#FFFFFF');
});

const RING = 12;
/** Radii of the ring of stars: wide and a little seen from above. */
const RING_X = 1.62;
const RING_Y = 1.36;

function ringOfStars(ctx: Ctx, stage: Stage, u: number, calm: boolean): void {
  const { x, y, r: R } = stage.geode;
  const base = ctx.globalAlpha;
  const turn = calm ? 0 : u * 0.16;
  for (let i = 0; i < RING; i++) {
    const k = calm ? clamp(u / 0.2, 0, 1) : clamp((u - i * 0.055) / 0.24, 0, 1);
    if (k <= 0) return;
    const a = -Math.PI / 2 + (i / RING) * TAU + turn;
    const big = i % 3 === 0;
    const wink = calm ? 1 : 0.88 + 0.12 * Math.sin(u * 4 + i * 1.7);
    const s = R * (big ? 0.21 : 0.13) * easeOutBack(k, 2.4) * wink;
    // each flies out from the crystal to its place in the ring
    const far = 0.55 + 0.45 * easeOutCubic(k);
    const px = x + Math.cos(a) * R * RING_X * far;
    const py = y - R * 0.34 + Math.sin(a) * R * RING_Y * far;
    if (py - s < stage.y || py + s > stage.y + stage.h) continue;
    ctx.globalAlpha = base * k;
    ctx.drawImage(starSprite(big), px - s, py - s, s * 2, s * 2);
  }
  ctx.globalAlpha = base;
}

export const mythicFind: FindPainter = {
  back({ ctx, stage, reveal: r, ms, since: u, calm }) {
    const { x, y, r: R } = stage.geode;
    const base = ctx.globalAlpha;
    if (u < 0) {
      if (r.from && ms < 500) return;
      // the heart of the stone: at each beat the light behind it goes deeper
      const beat = calm ? 0.4 : heart(ms);
      const s = R * (1.25 + 0.5 * beat);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = base * (0.14 * clamp(ms / DARK_FOR, 0, 1) + 0.62 * beat);
      ctx.drawImage(glowSprite('#FF8A1A'), x - s, y - s, s * 2, s * 2);
      ctx.globalCompositeOperation = 'source-over';
      if (!calm) floating(ctx, stage, r, ms, base);
    } else {
      // the column stands from the open stone to the ceiling, then thins and stays
      const open = easeOutBack(clamp(u / 0.13, 0, 1), 1.2);
      const thin = 1 - 0.42 * clamp((u - 0.45) / 0.5, 0, 1);
      const w = 150 * (R / 96) * open * thin;
      const foot = y + R * 0.62;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = base * (calm ? 0.45 : 0.92 * thin * thin);
      ctx.drawImage(columnSprite(), x - w / 2, stage.y, w, foot - stage.y);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = base;
    }
  },
  // (over the points, behind the crystal)
  near({ ctx, stage, since: u, calm }) {
    if (u > 0.42) ringOfStars(ctx, stage, u - 0.42, calm);
  },
};

/** Small stones that forget their weight while the heart beats. */
function floating(ctx: Ctx, stage: Stage, r: Reveal, ms: number, base: number): void {
  const { x, r: R } = stage.geode;
  const tier = r.rock?.tier ?? 1;
  for (let i = 0; i < 9; i++) {
    const t = (ms - 230 - i * 26) / 1000;
    if (t <= 0) continue;
    const h = (j: number): number => hash(r.seed + i * 5.3 + j * 2.9);
    const side = i % 2 ? 1 : -1;
    const px = x + side * R * (0.55 + h(1) * 0.85);
    const py = stage.benchY - easeOutCubic(clamp(t / 0.7, 0, 1)) * R * (0.25 + h(2) * 0.85) - heart(ms) * R * 0.05;
    const size = R * (0.06 + h(3) * 0.08);
    const look = shardSprite(tier, 'MYTHIC', false, i % SHARDS);
    if (!look) return;
    ctx.save();
    ctx.globalAlpha = base * clamp(t / 0.08, 0, 1);
    ctx.translate(px, py);
    ctx.rotate(h(4) * TAU + t * (h(5) - 0.5) * 3);
    ctx.drawImage(look, -size, -size, size * 2, size * 2);
    ctx.restore();
  }
}

// ---------- a pair ----------

/** From one leap of the spark to the next (s). */
const SPARK_AGAIN = 0.35;

/** The two crystals know each other: a spark leaps from tip to tip as the second one stands, and once more. */
export const twinFind: FindPainter = {
  near({ ctx, stage, reveal: r, since, calm }) {
    if (!r.twin || calm || flown(r, since + r.hold)) return;
    const { x, y, r: R } = stage.geode;
    const first = beatOf(r).alone / 1000 + TWIN_LATE + 0.26;
    const u = since - first;
    // the second leap is a short one, and only where it can end before the crystals set off
    const brief = 0.22;
    const again = r.hold + first + SPARK_AGAIN + brief <= r.life - FLIGHT_TIME ? u - SPARK_AGAIN : -1;
    const life = again >= 0 ? brief : 0.34;
    const t = again >= 0 ? again : u;
    if (t < 0 || t > life) return;
    const far = twinApart(stage);
    // from tip to tip, or over the stamps that hang there
    const high = Math.min(y + R * 0.66 - twinSize(stage) * R * 0.86, r.isNew || r.newTwin || r.newRadiant || r.best ? y - R * 0.82 : Infinity);
    const k = clamp(t / 0.09, 0, 1);
    const power = (1 - (t / life) ** 3) * (again >= 0 ? 0.75 : 1);
    const tick = Math.floor(t * 30);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * k;
      const jag = i === 0 || i === n ? 0 : hash(r.seed + tick * 3.7 + i * 9.1) - 0.5;
      const px = x - far + s * far * 2;
      const py = high - Math.sin(s * Math.PI) * R * 0.34 + jag * R * 0.26;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= power;
    ctx.strokeStyle = 'rgba(120,200,255,0.5)';
    ctx.lineWidth = R * 0.24;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#7CCBFF';
    ctx.lineWidth = R * 0.095;
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = R * 0.045;
    ctx.stroke();
    for (const side of k < 1 ? [-1] : [-1, 1]) {
      const s = R * 0.42 * power;
      ctx.drawImage(glowSprite('#CFEFFF'), x + side * far - s, high - s, s * 2, s * 2);
    }
  },
};

// ---------- the frame of outlines ----------

/** Seconds in which the stage sinks into the dark and the outlines light up, and in which the burst carries them off. */
const OUTLINE_IN = 0.2;
const OUTLINE_OUT = 0.16;
/** Dim, never black: a black stage looks like a fault. */
const OUTLINE_DARK = 0.6;
const OUTLINE_PX = 420;
const outlines = new Map<string, HTMLCanvasElement>();

/** Only the edge of what `paint` draws, in pale gold. `paint` must stay clear of the canvas's rim. */
function outlineOf(key: string, w: number, h: number, thick: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  const hit = outlines.get(key);
  if (hit) return hit;
  const out = makeCanvas(w, h);
  // (a plain canvas: a second one from makeCanvas could throw the first away)
  const flat = document.createElement('canvas');
  flat.width = w;
  flat.height = h;
  const f = flat.getContext('2d')!;
  f.save();
  paint(f);
  f.restore();
  f.setTransform(1, 0, 0, 1, 0, 0);
  // halos and glows fall away: only what is solid has an outline
  f.globalCompositeOperation = 'destination-in';
  for (let i = 0; i < 4; i++) f.drawImage(flat, 0, 0);
  f.globalCompositeOperation = 'source-in';
  f.fillStyle = '#FFF0C0';
  f.fillRect(0, 0, w, h);
  const c = out.getContext('2d')!;
  for (let i = 0; i < 20; i++) c.drawImage(flat, Math.cos((i / 20) * TAU) * thick, Math.sin((i / 20) * TAU) * thick);
  c.globalCompositeOperation = 'destination-out';
  // stamped twice, so a soft edge is cut out whole
  c.drawImage(flat, 0, 0);
  c.drawImage(flat, 0, 0);
  return remember(outlines, key, out, 4);
}

const rockLine = (o: GeodeDrawOptions): HTMLCanvasElement => {
  const { img, key } = shellOf(o);
  return outlineOf(`${key}|${img ? 1 : 0}`, OUTLINE_PX, OUTLINE_PX, 4.5, (c) => stampShell(c, img, OUTLINE_PX));
};
/** The hammer upright, its grip at (half, 0.86 of the height). */
const TOOL_W = 1.5;
const TOOL_H = 1.75;
const TOOL_GRIP = 1.42;
const toolLine = (key: string, length: number, draw: (c: Ctx, x: number, y: number) => void): HTMLCanvasElement => {
  const k = 1.5;
  return outlineOf(`tool|${key}|${Math.round(length)}`, Math.ceil(length * TOOL_W * k), Math.ceil(length * TOOL_H * k), 4, (c) => {
    c.scale(k, k);
    draw(c, (length * TOOL_W) / 2, length * TOOL_GRIP);
  });
};

/** Is this the instant of outlines? Reduced motion goes without it. */
export const outlined = (r: Reveal, t: number, calm: boolean): boolean =>
  !calm && !r.miss && gradeOf(r) === 'MYTHIC' && !r.radiant && r.hold > 0.3 && t >= r.hold - OUTLINE_IN && t < r.hold + OUTLINE_OUT;

/**
 * One breath before a Mythic: the room sinks into the dark while a line of light grows round the rock and
 * the hammer, and the burst throws the rock's line outwards. `since` is seconds from the burst (negative before). `draw` paints the hammer upright with its grip at (x, y); `key` says which one it is.
 */
export function drawOutlines(
  ctx: Ctx, stage: Stage, width: number, o: GeodeDrawOptions, lift: number, hammer: { x: number; y: number; angle: number }, length: number,
  key: string, since: number, draw: (c: Ctx, x: number, y: number) => void,
): void {
  const out = clamp(since / OUTLINE_OUT, 0, 1);
  const come = clamp(1 + since / OUTLINE_IN, 0, 1);
  const k = come * come * (3 - 2 * come) * (1 - out);
  const base = ctx.globalAlpha;
  ctx.save();
  ctx.fillStyle = '#080304';
  ctx.globalAlpha = base * OUTLINE_DARK * k * (1 - out) * (1 - out); // the dark is gone before the line is
  ctx.fillRect(-30, stage.y - 30, width + 60, stage.h + 60);
  ctx.globalAlpha = base * k;
  ctx.save();
  ctx.translate(0, -lift);
  onRock(ctx, o);
  const grow = 1 + 0.45 * easeOutCubic(out);
  ctx.scale(grow, grow);
  ctx.drawImage(rockLine(o), -BOX_X * o.r, -BOX_TOP * o.r, BOX_W * o.r, BOX_W * o.r);
  ctx.restore();
  ctx.translate(hammer.x, hammer.y);
  ctx.rotate(hammer.angle);
  ctx.drawImage(toolLine(key, length, draw), (-length * TOOL_W) / 2, -length * TOOL_GRIP, length * TOOL_W, length * TOOL_H);
  ctx.restore();
}

// ---------- Epic ----------

/** The frame the stage lights up with for an Epic: a thin violet rim. The greater finds need none. */
export function drawRankFrame(ctx: Ctx, stage: Stage, width: number, r: Reveal, u: number, calm: boolean): void {
  if (gradeOf(r) !== 'EPIC' || r.twin || u <= 0) return;
  const k = clamp(u / 0.6, 0, 1);
  if (k >= 1) return;
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * (1 - easeInCubic(k)) * (calm ? 0.7 : 0.75 + 0.25 * Math.cos(u * 22));
  ctx.strokeStyle = RARITY_COLOR.EPIC;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, stage.y + 1.5, width - 3, stage.h - 3);
  ctx.globalAlpha = base;
}
