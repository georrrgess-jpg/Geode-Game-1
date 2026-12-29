/**
 * The duel as a picture: the room and its camera, the Titan, the hammer that comes in from the edge, and
 * everything that flies. One live canvas over two painted ones. Every effect lives in a fixed pool and
 * every soft light is painted before the entrance, so a frame makes nothing.
 */
import { displayFont } from '../shared/theme';
import { bodyFor } from './bodies';
import type { DuelView } from './duel';
import { type Actor, createActor, ICICLE_MID, icicleAt } from './poses';
import { createRig, type Rig } from './rig';
import { sprite } from '../render/sprites';
import {
  bakeCrystal, bakeDust, bakeFlare, bakeRay, bakeWeather, lookOf, OVER_H, OVER_W, paintRoom, placeOf, type Room, type TitanPlace,
} from './uiArena';
import { bakeStar, breakOpen, burstOff, type Score, scoreOf } from './uiFinale';
import { BAND_H, CORE_BIG, createSigns, ringReach, SEAL_HUES, softLight, type Signs } from './uiSigns';
import { createWounds } from './uiWounds';

export { lookOf };

/** Upright he stays below the health bar and the line under it: on a short phone a raised hand and its ring lay under them. */
const UNDER_BAR = 154;
const TAU = Math.PI * 2;
const LINE = '#2A130C';
const FEET = 0.82;
/** The hammer: from the edge to the blow, back from it, and away. */
const SWING = 0.09;
const REBOUND = 0.16;
/** A tap counts from when the player saw it, a little before now. */
const LAG = 0.035;
const AWAY = 0.12;
const CHIPS = 64;
const GEMS = 40;
const MOTES = 16;
/** How the hammer leans as it lands, and how finely its trail is cut. */
const TILT = -0.34;
/** What shines through a sandstorm: the eyes of the riddle, then its seals. */
const SHINING = ['gem1', 'gem2', 'gem3', 'seal1', 'seal2', 'seal3'] as const;
const TRAIL = 10;
const calmOf = (calm: () => boolean, v: number): number => (calm() ? 0 : v);

/** What happens while he breaks open: a piece goes, he opens, the crystal is up, he is down, all is told. */
export type Beat = 'burst' | 'open' | 'top' | 'sit' | 'over';
/** What a blow of the hammer weighs. */
export type Weight = 'good' | 'perfect' | 'strike' | 'last' | 'armour' | 'finish';
const HEFT: Record<Weight, { stop: number; shake: number; chips: number; flare: number }> = {
  good: { stop: 0.04, shake: 4, chips: 6, flare: 0.7 },
  perfect: { stop: 0.08, shake: 8, chips: 11, flare: 1.2 },
  strike: { stop: 0.04, shake: 4, chips: 7, flare: 0.8 },
  last: { stop: 0.08, shake: 8, chips: 14, flare: 1.3 },
  armour: { stop: 0.14, shake: 14, chips: 26, flare: 1.7 },
  finish: { stop: 0.3, shake: 14, chips: 30, flare: 2.4 },
};
/** How hard it throws him back, and how many rays of light burst from the place. */
const THROW: Record<Weight, { push: number; rays: number; long: number }> = {
  good: { push: 0.42, rays: 0, long: 0 },
  perfect: { push: 0.78, rays: 7, long: 0.34 },
  strike: { push: 0.3, rays: 0, long: 0 },
  last: { push: 0.85, rays: 9, long: 0.42 },
  armour: { push: 1.25, rays: 12, long: 0.62 },
  finish: { push: 0.6, rays: 14, long: 0.8 },
};
const RAYS = 0.36;

/** Where things are on the screen, in CSS pixels. */
export interface Frame {
  w: number;
  h: number;
  wide: boolean;
  /** Between his feet. */
  x: number;
  feet: number;
  /** The figure is this high; a hundredth of it is a unit. */
  figure: number;
  /** The thumb's place, and the middle of a struck half of the floor. */
  thumbX: number;
  thumbY: number;
  floorY: number;
}

export interface Scene {
  readonly canvas: HTMLCanvasElement;
  readonly room: Room;
  readonly frame: Frame;
  readonly rig: Rig;
  /** Seconds the whole world stands still for the weight of a blow. */
  readonly stop: number;
  resize(w: number, h: number): void;
  /** Everything a duel needs is painted here, before its entrance. */
  prepare(tier: number, hammer: HTMLImageElement | null): void;
  /** The room again, once its pictures are here. */
  paint(): void;
  /** The hammer comes down on a place given in units from the feet, or on a core. */
  strike(x: number, y: number, weight: Weight, damage: number): void;
  /** The last blow, on his heart, and all that comes of it. `loot`: pictures of what he pays; `beat` is told each part as it happens. */
  strikeHeart(clean: boolean, loot: readonly HTMLImageElement[], beat: (what: Beat) => void): void;
  /** On a core by its id: where it was drawn last. */
  strikeCore(id: number, weight: Weight, damage: number): void;
  hurt(): void;
  /** Takes the damage numbers away: words are coming where they stand. */
  hush(): void;
  /** A foot or a fist on the floor; -1, 0, 1 for the side. */
  stomp(power: number, side?: number): void;
  /** The player steps aside. */
  step(side: number): void;
  /** Where the finger is, for his eyes and the bar round it. */
  touch(x: number, y: number): void;
  /** The core under a finger, or -1; for the three seals 0, 1, 2. */
  coreAt(x: number, y: number): number;
  sealAt(x: number, y: number): number;
  /** The three seals on her body, in screen pixels: null while she is not drawn. */
  seals(): Array<{ x: number; y: number } | null>;
  /** Screen places of what waits to be struck. */
  cores(): Array<{ id: number; x: number; y: number }>;
  /** 0 far off and black, 1 in front of you; `lit`: his eyes; `dark`: how much of him is a shadow. */
  enter(near: number, lit: number, dark: number): void;
  /** Open for good, whatever was still to come: he sits, the crystal over his head. */
  open(): void;
  /** Where the camera goes for the cards at the end. */
  ending(on: boolean): void;
  readonly hammerHeld: number;
  clear(): void;
  /** `dt` is the world's time, `real` the clock's; `v` null keeps him idle. */
  draw(dt: number, real: number, v: DuelView | null): void;
}

function digits(): HTMLCanvasElement[] {
  return [...'0123456789-'].map((ch) => {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    if (!g) return c;
    const font = displayFont(56);
    g.font = font;
    c.width = Math.ceil(g.measureText(ch).width) + 16;
    c.height = 76;
    g.font = font;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 14;
    g.strokeStyle = LINE;
    g.strokeText(ch, 8, 40);
    const shine = g.createLinearGradient(0, 16, 0, 62);
    shine.addColorStop(0, '#ffffff');
    shine.addColorStop(0.6, '#ffd23f');
    g.fillStyle = shine;
    g.fillText(ch, 8, 40);
    return c;
  });
}

function shard(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 40;
  const g = c.getContext('2d');
  if (!g) return c;
  g.lineJoin = 'round';
  g.beginPath();
  for (const [x, y] of [[36, 17], [19, 35], [5, 21], [21, 7]] as const) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = LINE;
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, 0.4)';
  g.beginPath();
  for (const [x, y] of [[30, 17], [21, 10], [10, 21]] as const) g.lineTo(x, y);
  g.fill();
  return c;
}

export function createScene(calm: () => boolean): Scene {
  const canvas = document.createElement('canvas');
  canvas.className = 'tt-live';
  const c = canvas.getContext('2d')!;
  const room: Room = { back: document.createElement('canvas'), ground: document.createElement('canvas') };
  room.back.className = 'tt-room';
  room.ground.className = 'tt-room';
  const frame: Frame = { w: 1, h: 1, wide: false, x: 0, feet: 0, figure: 100, thumbX: 0, thumbY: 0, floorY: 0 };

  let dpr = 1;
  let tier = 0;
  let rig: Rig = createRig(null, { calm });
  let actor: Actor = createActor(rig);
  let signs: Signs | null = null;
  let hammer: HTMLImageElement | null = null;
  let look = lookOf(2);
  let place: TitanPlace = placeOf(2);
  let glow = softLight('#ffffff');
  let hot = softLight('#ff8a2a');
  let sealLight: readonly HTMLCanvasElement[] = []; // the Sphinx's three colours, for her storm
  let air: HTMLCanvasElement | null = null;
  let flare: HTMLCanvasElement | null = null;
  let dust: HTMLCanvasElement | null = null;
  let shards: HTMLCanvasElement[] = [];
  let crystals: HTMLCanvasElement[] = [];
  let pile: HTMLCanvasElement[] = []; // of them, what lies round him at the end
  let heartPic: HTMLCanvasElement | null = null;
  let ray: HTMLCanvasElement | null = null;
  let star: HTMLCanvasElement | null = null;
  let numbers: HTMLCanvasElement[] = [];

  let t = 0; // the world's clock
  let clock = 0; // the real one
  let stop = 0;
  let quake = 0;
  let quakeFor = 0;
  let near = 1;
  let lit = 0;
  let dark = 0;
  let veil = 0;
  let shadeNow = 0;
  let opened = false;
  let ended = false;
  let endK = 0;
  let punch = 0;
  let leanTo = 0;
  let lean = 0;
  let leanAt = -9;
  let zoom = 1;
  let grip = 0; // how far the last hammer has grown
  /** The raised hammer of the last blow as it was drawn last: the blow starts from right here. */
  const arm = { up: false, x: 0, y: 0, len: 120, back: 0.62 };
  /** Where the needle stood when you let go: the arc stays for as long as the hammer falls. */
  const loose = { needle: 0 as number | null, x: 0, y: 0 };
  let touchX = 0;
  let touchY = 0;
  let touched = false;
  let beamNow = 0;
  let floorHit = 0;
  let centre = 0;
  let ringX = 0;
  let ringY = 0;
  const path = new Float32Array((TRAIL + 1) * 2);
  const cam = { x: 0, y: 0, k: 1 };
  const spot = { x: 0, y: 0 };
  const ice = { x: 0, y: 0, turn: 0, scale: 1 };
  const seat = { x: 0, y: 0 };
  /** Cores as drawn last: id, x, y in screen pixels. */
  const shown = Array.from({ length: 16 }, () => ({ id: -1, x: 0, y: 0, big: false, at: -9 }));

  const swing = { on: false, t: 0, x: 0, y: 0, dir: 1, weight: 'good' as Weight, damage: 0, hit: false, len: 0 };
  const chips = Array.from({ length: CHIPS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, s: 0, t: 9, life: 1, pic: 0 }));
  const gems = Array.from({ length: GEMS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, s: 0, t: 9, life: 1, pic: 0 }));
  const shocks = Array.from({ length: 6 }, () => ({ x: 0, y: 0, t: 9, r: 0, flat: 1 }));
  const flares = Array.from({ length: 4 }, () => ({ x: 0, y: 0, t: 9, r: 0 }));
  const puffs = Array.from({ length: 14 }, () => ({ x: 0, y: 0, vx: 0, t: 9, s: 0 }));
  const hits = Array.from({ length: 6 }, () => ({ x: 0, y: 0, t: 9, n: 0, big: false }));
  const motes = Array.from({ length: MOTES }, (_, i) => ({ x: ((i * 61) % 97) / 97, y: ((i * 37) % 89) / 89, k: 0.65 + ((i * 29) % 17) / 21 }));
  /** Thrown back by a blow: his whole figure tips and gives, and swings home. */
  const knock = { tilt: 0, v: 0, give: 0 };
  /** The rays of a great blow, and the room behind him that goes dark for it. */
  const blast = { t: 9, x: 0, y: 0, n: 0, long: 0, dim: 0, turn: 0 };
  const wounds = createWounds();
  /** He breaks open: how far it has come, where the crystal left him, and how his whole figure is thrown about. */
  const fin = {
    on: false, clean: false, t: 0, n: 0, open: false, top: false, sat: false, over: false, score: scoreOf(false, false) as Score,
    x: 0, y: -32, tilt: 0, push: 0, lift: 0, squash: 0, turn: 0, small: 1,
    loot: [] as readonly HTMLImageElement[], beat: null as ((what: Beat) => void) | null,
  };
  /** The crystal as it is drawn: screen pixels, and its size in units of its picture. */
  const gem = { x: 0, y: 0, k: 1 };
  /** What he pays, on its way past the player: it grows as it comes. */
  const prizes = Array.from({ length: 16 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, t: 9, wait: 0, pic: 0 }));
  let rush = 0; // how far the light of a beam has run
  let realNow = 0; // seconds of this frame by the clock
  let nChip = 0;
  let nGem = 0;
  let nShock = 0;
  let nFlare = 0;
  let nPuff = 0;
  let nHit = 0;

  const unit = (): number => frame.figure / 100;
  /** From units at his feet to where the camera shows them. */
  const toScreen = (x: number, y: number, out: { x: number; y: number }): void => {
    const u = unit();
    out.x = (x * u) * cam.k + frame.x + cam.x;
    out.y = (y * u) * cam.k + frame.feet + cam.y;
  };

  function chip(x: number, y: number, n: number, force: number): void {
    if (calm()) return;
    for (let i = 0; i < n; i++) {
      const p = chips[nChip++ % CHIPS]!;
      const a = Math.random() * TAU;
      const v = force * (0.45 + Math.random() * 0.75);
      // a heavy blow stands still as it lands: its chips are already on their way then, clear of the place it hit
      const r = 26 + Math.random() * n * 2.6;
      p.x = x + Math.cos(a) * r; p.y = y + Math.sin(a) * r; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v - force * 0.45;
      p.a = a; p.va = (Math.random() - 0.5) * 16; p.s = 9 + Math.random() * 15; p.t = 0; p.life = 0.55 + Math.random() * 0.4;
      p.pic = i % 4;
    }
  }
  function burst(x: number, y: number, n: number): void {
    const many = calm() ? Math.min(8, n) : n;
    for (let i = 0; i < many; i++) {
      const p = gems[nGem++ % GEMS]!;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.7;
      const v = 260 + Math.random() * 430;
      const out = 0.03 + Math.random() * 0.13;
      p.x = x + Math.cos(a) * v * out; p.y = y + Math.sin(a) * v * out; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.a = Math.random() * TAU; p.va = (Math.random() - 0.5) * 10; p.s = 18 + Math.random() * 24; p.t = 0; p.life = 1.5 + Math.random() * 0.7;
      p.pic = i % crystals.length;
    }
  }
  function shake(px: number): void {
    if (calm()) return;
    quake = Math.max(quake, px);
    quakeFor = 0.32;
  }
  function shock(x: number, y: number, r: number, flat = 1): void {
    const s = shocks[nShock++ % shocks.length]!;
    s.x = x; s.y = y; s.r = r; s.t = 0; s.flat = flat;
  }
  function puff(x: number, y: number, power: number): void {
    if (calm()) return;
    for (let i = 0; i < 6; i++) {
      const p = puffs[nPuff++ % puffs.length]!;
      const side = i % 2 ? 1 : -1;
      p.x = x + side * i * 6; p.y = y; p.vx = side * (70 + i * 26) * power; p.t = 0; p.s = (54 + i * 9) * power;
    }
  }

  function land(): void {
    swing.hit = true;
    const heft = HEFT[swing.weight];
    const { x, y } = swing;
    stop = Math.max(stop, calmOf(calm, heft.stop));
    shake(heft.shake);
    chip(x, y, heft.chips, 330 + heft.chips * 7);
    shock(x, y, 46 + heft.flare * 30);
    const f = flares[nFlare++ % flares.length]!;
    f.x = x; f.y = y; f.r = 74 * heft.flare; f.t = 0;
    punch = Math.max(punch, heft.flare * 0.022);
    const u = unit() * cam.k;
    const { push, rays, long } = THROW[swing.weight];
    const side = Math.abs(x - frame.x) > 6 ? Math.sign(x - frame.x) : swing.dir;
    wounds.add(rig, (x - frame.x - cam.x) / u, (y - frame.feet - cam.y) / u, Math.min(1, heft.shake / 14));
    if (swing.weight === 'armour' || swing.weight === 'finish') wounds.blaze();
    if (!calm()) {
      knock.v -= side * push;
      knock.give = Math.max(knock.give, push * 0.085);
      if (rays) {
        blast.t = 0; blast.x = x; blast.y = y; blast.n = rays; blast.long = long * frame.figure; blast.turn = Math.random() * TAU;
        blast.dim = swing.weight === 'armour' || swing.weight === 'finish' ? 0.55 : 0;
      }
    }
    if (swing.damage > 0 && (swing.weight === 'strike' || swing.weight === 'last' || swing.weight === 'armour')) {
      const n = hits[nHit++ % hits.length]!;
      n.x = x; n.y = y - 26; n.n = Math.round(swing.damage); n.t = 0; n.big = swing.weight !== 'strike';
    }
    if (swing.weight === 'finish') {
      opened = true;
      fin.on = true;
      fin.t = 0;
      if (calm()) settle();
    }
  }
  function light(x: number, y: number, r: number): void {
    const f = flares[nFlare++ % flares.length]!;
    f.x = x; f.y = y; f.r = r; f.t = 0;
  }
  /** Swings back after a blow; it stands still with the world. */
  function recoil(dt: number): void {
    knock.v += (-150 * knock.tilt - 11 * knock.v) * dt;
    knock.tilt += knock.v * dt;
    knock.give *= Math.exp(-dt * 13);
  }
  /** Behind him, for a great blow alone. */
  function drawDim(): void {
    if (!blast.dim || blast.t >= RAYS) return;
    c.globalCompositeOperation = 'destination-over';
    c.globalAlpha = blast.dim * Math.min(1, (1 - blast.t / RAYS) * 1.6);
    c.fillStyle = '#1a0c07';
    c.fillRect(0, 0, frame.w, frame.h);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  function drawBlast(real: number): void {
    if (blast.t >= RAYS || !ray) return;
    // they stand with the stillness of the blow, already half way out
    if (stop <= 0 || blast.t < 0.06) blast.t += real;
    const k = Math.min(1, blast.t / RAYS);
    const e = 1 - (1 - k) ** 3;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, (1 - k) * 1.5);
    for (let i = 0; i < blast.n; i++) {
      const long = blast.long * (i % 2 ? 0.62 : 1) * (0.45 + 0.7 * e);
      const wide = long * 0.2 * (1 - k * 0.7);
      c.save();
      c.translate(blast.x, blast.y);
      c.rotate(blast.turn + (i / blast.n) * TAU + (i % 3) * 0.13);
      c.drawImage(ray, long * 0.16 * e, -wide / 2, long, wide);
      c.restore();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  // ------------------------------------------------------------ he breaks open
  const hasBody = (): boolean => !!bodyFor(tier) && !!sprite(rig.body.sheet);
  function openNow(): void {
    heartAt(spot);
    fin.x = spot.x; fin.y = spot.y;
    fin.open = true;
    breakOpen(rig, tier, fin.clean);
    wounds.pour(fin.x, fin.y, false);
  }
  /** Straight to the end of it. */
  function settle(): void {
    if (!fin.open) openNow();
    fin.top = fin.sat = fin.over = true;
    wounds.pour(fin.x, fin.y, true);
    fin.n = 9;
    fin.t = Math.max(fin.t, fin.score.over);
    fin.tilt = fin.push = fin.lift = fin.squash = fin.turn = 0;
    fin.small = 1;
    actor.finale = 'sit';
    rig.sit(1);
  }
  function finale(dt: number): void {
    if (!fin.on || dt <= 0 || calm()) return;
    fin.t += dt;
    const { score } = fin;
    const s = fin.t;
    while (fin.n < score.bursts.length && s >= score.bursts[fin.n]!) {
      const side = fin.n % 2 ? 1 : -1;
      burstOff(rig, tier, fin.n, spot);
      toScreen(spot.x, spot.y, seat);
      wounds.add(rig, spot.x, spot.y, 0.9);
      wounds.blaze();
      chip(seat.x, seat.y, 12, 440);
      light(seat.x, seat.y, 105);
      shock(seat.x, seat.y, 62);
      shake(7);
      fin.push += side * 0.95;
      actor.finale = side < 0 ? 'reelL' : 'reelR';
      fin.n++;
      fin.beat?.('burst');
    }
    if (!fin.open && s >= score.open) {
      openNow();
      toScreen(fin.x, fin.y, seat);
      burst(seat.x, seat.y, fin.clean ? 38 : 16);
      chip(seat.x, seat.y, fin.clean ? 26 : 12, 620);
      light(seat.x, seat.y, fin.clean ? 230 : 150);
      shock(seat.x, seat.y, fin.clean ? 210 : 120);
      if (fin.clean) shock(seat.x, seat.y, 330);
      shake(14);
      punch = Math.max(punch, 0.06);
      stop = Math.max(stop, fin.clean ? 0.08 : 0.05);
      actor.finale = 'up';
      fin.beat?.('open');
    }
    if (!fin.top && s >= score.top) {
      fin.top = true;
      fin.beat?.('top');
    }
    if (s >= score.drop) actor.finale = 'sit';
    if (!fin.sat && s >= score.sit) {
      fin.sat = true;
      puff(frame.x - frame.figure * 0.2, frame.feet + 4, 1.1);
      puff(frame.x + frame.figure * 0.2, frame.feet + 4, 1.1);
      shock(frame.x + cam.x, frame.feet + cam.y, 150, 0.24);
      shake(11);
      if (fin.loot.length) {
        for (let i = 0; i < prizes.length; i++) {
          const p = prizes[i]!;
          const side = (i % 2 ? 1 : -1) * (0.25 + ((i * 7) % 9) / 9);
          p.x = gem.x; p.y = gem.y; p.vx = side * frame.w * 0.62; p.vy = -190 - ((i * 53) % 5) * 45;
          p.a = side; p.va = side * 7; p.t = 0; p.wait = i * 0.022; p.pic = i % fin.loot.length;
        }
      }
      fin.beat?.('sit');
    }
    // his whole figure: knocked from side to side, off his feet, down with a bump and a small bounce
    fin.push += (-95 * fin.tilt - 7 * fin.push) * dt;
    fin.tilt += fin.push * dt;
    const air = fin.open ? Math.min(1, (s - score.open) / (score.drop - score.open)) : 0;
    const down = Math.max(0, Math.min(1, (s - score.drop) / (score.sit - score.drop)));
    const b = (s - score.sit) / 0.3;
    const b2 = (b - 1) / 0.6;
    const whirl = tier === 8 && fin.clean && hasBody();
    fin.lift = air * (1 - air) * 4 * (whirl ? 10 : 6) + down * (1 - down) * 12 + (b > 0 && b < 1 ? b * (1 - b) * 13 : b2 > 0 && b2 < 1 ? b2 * (1 - b2) * 4 : 0);
    fin.squash = b > 0 ? 0.11 * Math.exp(-b * 1.9) * Math.cos(b * 5.2) : 0;
    // the star turns once head over heels, a little smaller so that nothing leaves the screen
    fin.turn = whirl ? air * air * (3 - 2 * air) * TAU : 0;
    fin.small = whirl ? 1 - 0.2 * Math.sin(air * Math.PI) : 1;
    rig.sit(down * down);
    if (!fin.over && s >= score.over) {
      fin.over = true;
      fin.beat?.('over');
    }
  }
  /** Where the crystal is now, and how large. */
  function placeGem(): void {
    const { score } = fin;
    if (!fin.open) {
      heartAt(spot);
      toScreen(spot.x, spot.y, gem);
      gem.k = 0.8 + 0.2 * Math.min(1, fin.t / score.open) + 0.06 * Math.sin(clock * 22);
      return;
    }
    const u = Math.min(1, (fin.t - score.open) / (score.top - score.open));
    const e = 1 - (1 - u) ** 3;
    const over = -(rig.body.size[1] - (hasBody() ? 3 : -8));
    toScreen(fin.x * (1 - e), fin.y + (over - fin.y) * e + calmOf(calm, Math.sin(clock * 2.4) * 1.3 * e), gem);
    // the words of the win stand above it, however tall he is
    if (frame.h > frame.w) gem.y = Math.max(gem.y, frame.h * 0.25 * (1 - endK));
    gem.k = 1 + (fin.clean ? 0.36 : 0.12) * e + 0.35 * Math.sin(u * Math.PI);
  }
  /** Rays and light behind him, once the crystal is out. */
  function drawHalo(): void {
    if (!fin.on || !fin.open) return;
    placeGem();
    const u = unit() * cam.k;
    const e = Math.min(1, (fin.t - fin.score.open) / 0.5);
    const n = fin.clean ? 12 : 6;
    c.globalCompositeOperation = 'destination-over';
    if (ray) {
      for (let i = 0; i < n; i++) {
        const long = u * (fin.clean ? (i % 2 ? 62 : 96) : i % 2 ? 34 : 50) * e * (1 + calmOf(calm, 0.08 * Math.sin(clock * 3 + i * 2)));
        const wide = long * (i % 2 ? 0.2 : 0.27);
        c.save();
        c.translate(gem.x, gem.y);
        c.rotate((i / n) * TAU + calmOf(calm, clock * 0.32));
        c.globalAlpha = (i % 2 ? 0.34 : 0.5) * e;
        c.drawImage(ray, 0, -wide / 2, long, wide);
        c.restore();
      }
    }
    const s = u * (fin.clean ? 104 : 70) * e * (1 + calmOf(calm, 0.05 * Math.sin(clock * 5)));
    c.globalAlpha = 0.85;
    c.drawImage(hot, gem.x - s / 2, gem.y - s / 2, s, s);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  /** A cell of the sheet with its middle on a place of the screen; `k` is screen pixels a sheet pixel. */
  function cellAt(name: string, x: number, y: number, k: number, alpha: number, thin = 1): boolean {
    const cell = rig.body.cells[name];
    const img = cell && hasBody() ? sprite(rig.body.sheet) : null;
    if (!cell || !img) return false;
    const [bx, by, bw, bh] = cell.box;
    c.globalAlpha = alpha;
    c.drawImage(img, bx, by, bw, bh, x - (bw * k * thin) / 2, y - (bh * k) / 2, bw * k * thin, bh * k);
    c.globalAlpha = 1;
    return true;
  }
  /** Light out of the cracks while he reels, then the crystal itself, turning, and glints that run over it. */
  function drawGem(): void {
    if (!fin.on) return;
    placeGem();
    const u = unit() * cam.k;
    if (!fin.open && ray) {
      c.globalCompositeOperation = 'lighter';
      const grow = 0.4 + fin.n * 0.22;
      for (let i = 0; i < 7; i++) {
        const long = u * 46 * grow * (0.7 + 0.3 * Math.sin(clock * 31 + i * 2.4));
        c.save();
        c.translate(gem.x, gem.y);
        c.rotate(i * 0.9 + 0.3 + fin.tilt * 3);
        c.globalAlpha = 0.75;
        c.drawImage(ray, 0, -long * 0.16, long, long * 0.32);
        c.restore();
      }
      c.globalCompositeOperation = 'source-over';
    }
    const thin = fin.open ? 1 - 0.2 * calmOf(calm, Math.sin(clock * 1.7) ** 2) : 1;
    if (!cellAt('heart', gem.x, gem.y, (gem.k * u) / 10, 1, thin) && heartPic) {
      const s = 26 * gem.k * u;
      c.drawImage(heartPic, gem.x - (s * thin) / 2, gem.y - s / 2, s * thin, s);
    }
    if (!fin.open || !flare) return;
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < (fin.clean ? 3 : 1); i++) {
      const p = calm() ? 0.5 : (clock * 0.85 + i / 3) % 1;
      const on = Math.sin(p * Math.PI);
      const s = u * 17 * on;
      const turn = calm() ? i : Math.floor(clock * 0.85 + i / 3) + i;
      const x = gem.x + (((turn * 7) % 5) - 2) * 3.4 * u;
      const y = gem.y + (((turn * 11) % 7) - 3) * 2.8 * u;
      c.globalAlpha = on;
      c.drawImage(flare, x - s / 2, y - s / 2, s, s);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  /** Stars round a head that spins. */
  function drawStars(k: number): void {
    if (!star || k <= 0 || !rig.where('eyes', spot)) return;
    const real = hasBody();
    toScreen(real ? spot.x : 0, (real ? spot.y - 17 : -78) - fin.lift, seat);
    const u = unit() * cam.k;
    for (let i = 0; i < 5; i++) {
      const a = calmOf(calm, clock * 3.4) + (i / 5) * TAU;
      const far = 0.5 + 0.5 * Math.sin(a);
      const s = u * (6 + 4 * far) * k;
      c.globalAlpha = 0.45 + 0.55 * far;
      c.drawImage(star, seat.x + Math.cos(a) * 25 * u - s / 2, seat.y + Math.sin(a) * 6 * u - s / 2, s, s);
    }
    c.globalAlpha = 1;
  }
  function drawPrizes(dt: number): void {
    for (const p of prizes) {
      if (p.t >= 1.05) continue;
      if (p.wait > 0) { p.wait -= dt; continue; }
      p.t += dt;
      p.vy += 980 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += p.va * dt;
      const img = fin.loot[p.pic];
      if (!img) continue;
      const k = Math.min(1, p.t / 1.05);
      const s = 26 + 74 * k * k;
      const h = (s * img.naturalHeight) / img.naturalWidth;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.a);
      c.globalAlpha = Math.min(1, (1 - k) * 6);
      c.drawImage(img, -s / 2, -h / 2, s, h);
      c.restore();
    }
    c.globalAlpha = 1;
  }
  function blow(x: number, y: number, weight: Weight, damage: number): void {
    if (swing.on && !swing.hit) land();
    swing.on = true; swing.hit = false; swing.t = 0;
    swing.x = x; swing.y = y; swing.weight = weight; swing.damage = damage;
    // it comes from the side with more room, so all of it is seen
    swing.dir = x <= frame.x + 1 || weight === 'finish' ? 1 : -1;
    // the last blow is struck by the very hammer you raised, as big as you let it grow
    swing.len = weight === 'finish' && arm.up ? arm.len : reach();
    if (weight !== 'finish') grip = 0;
    if (calm()) { swing.t = SWING; land(); }
  }

  // ------------------------------------------------------------ drawing
  /** The hammer with its struck face at (x, y): `back` is how far it is drawn back, in radians. */
  function drawHammer(x: number, y: number, dir: number, len: number, back: number, slide: number, alpha: number): void {
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y);
    c.scale(dir, 1);
    const tilt = TILT;
    // from the face to the end of the handle, turned as it stands at the blow
    const hx = 0.33 * len;
    const hy = 0.55 * len;
    const px = hx * Math.cos(tilt) - hy * Math.sin(tilt);
    const py = hx * Math.sin(tilt) + hy * Math.cos(tilt);
    c.translate(px + slide * len * 0.7, py + slide * len * 0.45);
    c.rotate(tilt + back);
    if (hammer) {
      const tall = (len * hammer.naturalHeight) / hammer.naturalWidth;
      c.drawImage(hammer, -len * 0.5, -tall * 0.915, len, tall);
    } else {
      c.fillStyle = '#9C5A2A';
      c.strokeStyle = LINE;
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(-len * 0.05, -len * 0.55, len * 0.1, len * 0.55, 6);
      c.roundRect(-len * 0.34, -len * 0.8, len * 0.62, len * 0.32, 10);
      c.fill();
      c.stroke();
    }
    c.restore();
  }
  const reach = (): number => Math.min(240, frame.figure * (rig.body.size[0] / 100) * 0.58);
  /** Where the middle of the head is at a moment of the swing, 0 to 1. */
  function headAt(p: number, len: number, out: { x: number; y: number }): void {
    const e = p * p;
    const raised = swing.weight === 'finish' && arm.up;
    const back = (raised ? arm.back : 1.35) * (1 - e);
    const slide = raised ? 0 : 1 - e;
    const hx = 0.33 * len;
    const hy = 0.55 * len;
    const x = hx * Math.cos(TILT) - hy * Math.sin(TILT) + slide * len * 0.7 + Math.sin(TILT + back) * len * 0.55;
    const y = hx * Math.sin(TILT) + hy * Math.cos(TILT) + slide * len * 0.45 - Math.cos(TILT + back) * len * 0.55;
    out.x = (raised ? arm.x + (swing.x - arm.x) * e : swing.x) + x * swing.dir;
    out.y = (raised ? arm.y + (swing.y - arm.y) * e : swing.y) + y;
  }
  /** The air the head has cut: a sickle along its true path, wide at the head, a point where it ends. */
  function drawTrail(p: number, len: number, alpha: number): void {
    if (calm() || alpha <= 0 || p < 0.1) return;
    const n = TRAIL + 1;
    for (let i = 0; i < n; i++) {
      headAt(Math.max(0, p - (i / TRAIL) * 0.75), len, spot);
      path[i * 2] = spot.x; path[i * 2 + 1] = spot.y;
    }
    c.fillStyle = swing.weight === 'finish' ? '#ffe9a8' : '#fff4dc';
    for (let k = 0; k < 3; k++) {
      // three wedges, one inside the other: thicker air close to the head
      const last = TRAIL - k * 3;
      c.globalAlpha = alpha * (0.2 + k * 0.06);
      c.beginPath();
      for (let q = 0; q < last * 2; q++) {
        const i = q <= last ? q : last * 2 - q;
        const a = Math.max(0, i - 1) * 2;
        const b = Math.min(n - 1, i + 1) * 2;
        const dx = path[b]! - path[a]!;
        const dy = path[b + 1]! - path[a + 1]!;
        const w = (len * 0.19 * (1 - i / last) * (1 - k * 0.2) * (q <= last ? 1 : -1)) / (Math.hypot(dx, dy) || 1);
        c.lineTo(path[i * 2]! - dy * w, path[i * 2 + 1]! + dx * w);
      }
      c.fill();
    }
    c.globalAlpha = 1;
  }
  /** The glow of the hammer that ends it. */
  function drawHot(x: number, y: number, len: number, k: number): void {
    if (k <= 0.05) return;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.5 * k;
    const s = len * 1.55;
    c.drawImage(hot, x - s * 0.4, y - s * 0.5, s, s);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  function drawSwing(real: number): void {
    if (!swing.on) return;
    const { len } = swing;
    if (swing.t < SWING) {
      swing.t = Math.min(SWING, swing.t + real);
      const p = swing.t / SWING;
      const e = p * p;
      if (swing.weight === 'finish' && arm.up) {
        // the camera still moves: the blow goes where his heart is now
        heartAt(spot);
        toScreen(spot.x, spot.y, seat);
        swing.x = seat.x; swing.y = seat.y;
        const x = arm.x + (seat.x - arm.x) * e;
        const y = arm.y + (seat.y - arm.y) * e;
        drawTrail(p, len, 1);
        drawHot(x, y, len, grip);
        drawHammer(x, y, 1, len, arm.back * (1 - e), 0, 1);
        if (swing.t >= SWING) land();
        return;
      }
      drawTrail(p, len, 1);
      drawHammer(swing.x, swing.y, swing.dir, len, 1.35 * (1 - e), 1 - e, 1);
      if (swing.t >= SWING) land();
      return;
    }
    if (stop <= 0) swing.t += real;
    const u = swing.t - SWING;
    if (u > REBOUND + AWAY) { swing.on = false; return; }
    const b = Math.min(1, u / REBOUND);
    const back = calmOf(calm, 0.62 * (1 - (1 - b) * (1 - b)));
    const a = Math.max(0, (u - REBOUND) / AWAY);
    drawTrail(1, len, 1 - b * 2.5);
    if (swing.weight === 'finish') drawHot(swing.x, swing.y, len, grip * (1 - b));
    drawHammer(swing.x, swing.y, swing.dir, len, back, a * 0.8, 1 - a);
  }

  /** The middle of his belly, where the last crystal sits. */
  function heartAt(out: { x: number; y: number }): void {
    const drawnBody = !!bodyFor(tier) && !sprite(rig.body.sheet); // the boulder stands in: its cores are elsewhere
    if (drawnBody) { out.x = 0; out.y = -32; return; }
    if (rig.where(rig.body.cores.findIndex((k) => k.part === 'body' || k.part === 'dial' || k.part === 'door'), out)) return;
    // a body whose cores are all on his limbs: the middle of his belly
    if (rig.where('body', out)) out.y -= 15; else { out.x = 0; out.y = -32; }
  }

  /** What he breathes at you: three wedges of light, one inside the other, wavering. */
  function drawBeam(v: DuelView, real: number): void {
    const m = v.move;
    const holds = m?.move.verb === 'hold' && !m.answered;
    const want = holds && m.left <= 0 ? 1 : 0;
    beamNow += (want - beamNow) * 0.35;
    const push = m?.held ? m.beam : 0; // the longer it lasts, the harder it presses
    if (!holds && beamNow < 0.03) return;
    if (!rig.where('door', spot) && !rig.where('mouth', spot)) { spot.x = 0; spot.y = -40; }
    toScreen(spot.x, spot.y, seat);
    const { x, y } = seat;
    c.globalCompositeOperation = 'lighter';
    if (holds && m.left > 0) {
      // he draws breath: light gathers where it will come from
      const s = (60 + 150 * m.p) * (1 + 0.06 * Math.sin(clock * 40));
      c.globalAlpha = 0.35 + 0.6 * m.p;
      c.drawImage(hot, x - s / 2, y - s / 2, s, s);
    }
    if (beamNow >= 0.03) {
      const held = !!m?.held;
      const tx = touched ? touchX : frame.thumbX;
      const jolt = calmOf(calm, held ? 1 + push * 4.5 : 0);
      const ty = held ? (touched ? touchY : frame.thumbY) - 112 + push * 26 + Math.sin(clock * 83) * jolt * 0.6 : frame.h + 40;
      const colors = [look.breath, look.breath, '#fff6dc'];
      const alphas = [0.7, 0.5, 0.9];
      const wide = [62, 40, 19];
      for (let i = 0; i < 3; i++) {
        // the outer flame covers, so it is seen on snow and on gold too
        c.globalCompositeOperation = i ? 'lighter' : 'source-over';
        const w = wide[i]! * beamNow * (0.72 + 0.6 * push + calmOf(calm, 0.1 * Math.sin(clock * 47 + i * 2) + 0.07 * Math.sin(clock * 29 + i)));
        c.globalAlpha = alphas[i]! * beamNow;
        c.fillStyle = colors[i]!;
        c.beginPath();
        c.moveTo(x - w * 0.34, y);
        c.quadraticCurveTo((x + tx) / 2 - w * 0.75, (y + ty) / 2, tx - w, ty);
        c.lineTo(tx + w, ty);
        c.quadraticCurveTo((x + tx) / 2 + w * 0.75, (y + ty) / 2, x + w * 0.34, y);
        c.closePath();
        c.fill();
      }
      // balls of light run down it, faster and faster toward the moment to let go
      rush += real * (1.5 + push * push * 5);
      if (!calm()) {
        for (let i = 0; i < 5; i++) {
          const k = (rush + i / 5) % 1;
          const s = (34 + 74 * k) * (0.75 + 0.5 * push);
          c.globalAlpha = beamNow * Math.min(1, k * 5) * (0.55 + 0.4 * push);
          c.drawImage(glow, x + (tx - x) * k - s / 2, y + (ty - y) * k - s * 0.36, s, s * 0.72);
        }
      }
      c.globalAlpha = 0.9 * beamNow;
      const src = 140 * (0.85 + 0.45 * push + calmOf(calm, 0.1 * Math.sin(clock * 37)));
      c.drawImage(hot, x - src / 2, y - src / 2, src, src);
      if (held) {
        // it breaks on the raised hammer
        const hit = 1 + push * 0.5 + calmOf(calm, 0.12 * Math.sin(clock * 61));
        c.drawImage(hot, tx - 130 * hit, ty - 100 * hit, 260 * hit, 200 * hit);
        c.drawImage(glow, tx - 95 * hit, ty - 62 * hit, 190 * hit, 124 * hit);
        c.globalCompositeOperation = 'source-over';
        drawHammer(tx - 74 + Math.sin(clock * 97) * jolt * 0.7, ty + 8, 1, 150, 0.34 - push * 0.3 + Math.sin(clock * 52) * jolt * 0.014, 0, 1);
      }
      if (held && !calm() && Math.random() < 0.25 + push * 0.6) chip(tx + (Math.random() - 0.5) * 60, ty, 1, 260);
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  function drawEyes(): void {
    if (lit <= 0) return;
    const p = rig.body.parts.find((q) => q.name === 'pupils');
    const one = !bodyFor(tier) ? place.eyes : null;
    const s = frame.figure * 0.26 * near;
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, lit);
    const n = one ? one.length : 2;
    for (let i = 0; i < n; i++) {
      if (one) {
        spot.x = one[i]![0] * 100 - 50;
        spot.y = one[i]![1] * 100 - 96;
      } else {
        rig.where('eyes', spot);
        spot.x += (i ? 1 : -1) * (p ? (p.box[2] - p.box[3]) / 20 : 8);
      }
      const x = frame.x + spot.x * unit() * near * cam.k + cam.x;
      const y = frame.feet + spot.y * unit() * near * cam.k + cam.y;
      c.drawImage(hot, x - s / 2, y - s / 2, s, s);
      c.drawImage(glow, x - s / 5, y - s / 5, s / 2.5, s / 2.5);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  /** His heart lies bare from the start of the last blow until the hammer is on it. */
  const bare = (v: DuelView | null): boolean => !opened && (v?.act === 'finish' || !!v?.done?.won);

  /** Sand that drives past in front of her; her eyes and the seals shine through it. */
  function drawStorm(v: DuelView, real: boolean): void {
    const name = rig.body.arena.glow;
    const sand = name ? sprite(name) : null;
    if (sand) {
      // it fits its own edge: two side by side, twice, the near one larger and faster
      for (let i = 0; i < 2; i++) {
        const w = frame.w * (1.5 + i);
        const h = frame.h * (1 + i * 0.25);
        const x = -((calmOf(calm, clock) * (0.16 + i * 0.22)) % 1) * w;
        c.globalAlpha = veil * (0.4 - i * 0.12);
        for (let at = x; at < frame.w; at += w) c.drawImage(sand, at, frame.h - h, w, h);
      }
    }
    c.globalAlpha = 1;
    if (!real) return;
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < SHINING.length; i++) {
      if (!rig.where(SHINING[i]!, spot)) continue;
      toScreen(spot.x, spot.y, seat);
      const s = unit() * cam.k * (i < 3 ? 17 : 22) * (1 + calmOf(calm, 0.08 * Math.sin(clock * 4 + i)));
      // the eye that blinks now is told from the others
      const m = v.move;
      const told = i < 3 && m?.move.order && m.blink >= 0 && m.move.order[m.blink] === i && m.blink !== m.move.lie;
      c.globalAlpha = veil * (told ? 0.6 : i < 3 ? 0.16 : 0.4);
      c.drawImage(sealLight[i % 3] ?? glow, seat.x - s / 2, seat.y - s / 2, s, s);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  function drawTitan(v: DuelView | null, dt: number): void {
    t += dt;
    const real = hasBody();
    rig.edge(frame.x / (unit() * cam.k));
    if (bare(v) && real && rig.body.cells.coreOpen) {
      heartAt(spot);
      rig.prop('coreOpen', spot.x, spot.y, 0, 1.25 + 0.12 * Math.sin(clock * 9), 1);
    }
    if (fin.on && !fin.open && tier === 7 && rig.body.cells.dial && rig.where('dial', spot)) {
      // the last clicks of his own lock
      rig.prop('dial', spot.x, spot.y, fin.n * 40, 1, 1);
    }
    if (fin.on && !fin.open && tier === 3 && rig.body.cells.ring1) {
      // the rings of her riddle turn until they make one eye
      heartAt(spot);
      const k = Math.max(0, 1 - fin.t / fin.score.open);
      rig.prop('ring1', spot.x, spot.y, 48 * k, 1, 1);
      rig.prop('ring2', spot.x, spot.y, -100 * k, 1, 1);
      rig.prop('ring3', spot.x, spot.y, 135 * k, 1, 1);
    }
    c.save();
    c.translate(frame.x + cam.x, frame.feet + cam.y - fin.lift * unit() * cam.k);
    const give = fin.squash + knock.give;
    c.scale(cam.k * near * (1 + give), cam.k * near * (1 - give));
    c.rotate(fin.tilt + knock.tilt);
    if (fin.turn) {
      const mid = -44 * unit();
      c.translate(0, mid);
      c.rotate(fin.turn);
      c.scale(fin.small, fin.small);
      c.translate(0, -mid);
    }
    rig.draw(c, 0, 0, frame.figure, t);
    wounds.draw(c, rig, unit(), realNow, calm(), glow, hot);
    c.restore();

    // only he is on this canvas so far: a tint laid over what is there is a tint of him
    const want = v?.act === 'opening' ? 0.12 : 0;
    shadeNow += (want - shadeNow) * 0.2;
    // a sandstorm is a warm haze: she must stay readable through it
    const cover = Math.max(dark, veil * (v?.veil === 'sand' ? 0.34 : rig.body.cells.glowHeart ? 0.62 : 0.9), shadeNow);
    if (cover > 0.01) {
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = cover;
      c.fillStyle = v?.veil === 'sand' ? '#c08a4c' : '#1a0c07';
      c.fillRect(0, 0, frame.w, frame.h);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
    // behind him, and only now: his cracks are laid on whatever is there
    drawHalo();
    if (veil > 0.02 && v?.veil === 'sand') drawStorm(v, real);
    if (veil > 0.05 && v?.veil !== 'sand') {
      // in the dark his heart and his fists still glow
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = veil * 0.85;
      for (const part of ['handL', 'handR', 'heart'] as const) {
        if (part === 'heart') heartAt(spot);
        else if (!rig.where(part, spot)) continue;
        toScreen(spot.x, spot.y, seat);
        // her own lights are kept at half size in the sheet
        if (cellAt(part === 'heart' ? 'glowHeart' : part === 'handL' ? 'glowHandL' : 'glowHandR', seat.x, seat.y, (unit() * cam.k) / 5, veil)) continue;
        c.globalAlpha = veil * 0.85;
        const s = frame.figure * 0.3;
        c.drawImage(hot, seat.x - s / 2, seat.y - s / 2, s, s);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
    drawEyes();
  }

  function drawHeart(v: DuelView): void {
    // a body with no core of its own: a crystal in the light of the crack
    if (rig.body.cells.coreOpen && bodyFor(tier)) return;
    heartAt(spot);
    toScreen(spot.x, spot.y, seat);
    const s = 26 * unit() * cam.k * (1 + 0.06 * Math.sin(clock * 8)) * (v.done ? 1 : Math.min(1, v.since * 3));
    if (heartPic) c.drawImage(heartPic, seat.x - s / 2, seat.y - s / 2, s, s);
  }

  function drawSigns(v: DuelView): void {
    if (!signs) return;
    const r = Math.max(30, Math.min(42, frame.figure * 0.1));
    if (v.tell) signs.tell(c, v.tell, frame.x, frame.w, frame.floorY);
    const m = v.act === 'string' ? v.move : null;
    if (m && !(m.answered && m.move.verb !== 'dodge')) {
      const { verb, limb, order, prop } = m.move;
      if (order) signs.seals(c, m, seal, clock);
      else if (verb === 'dodge') signs.floor(c, m, frame.x, frame.w, frame.floorY, clock);
      else if (verb === 'hold') signs.hold(c, m, touched && m.held ? touchX : frame.thumbX, touched && m.held ? touchY : frame.thumbY, clock);
      else {
        const side = limb === 'L' ? -1 : limb === 'R' ? 1 : m.id % 2 ? -1 : 1;
        if (prop === 'icicle') {
          icicleAt(m, m.move.rally?.[0] ?? 0, ice);
          const a = (ice.turn * Math.PI) / 180;
          spot.x = ice.x - Math.sin(a) * ICICLE_MID * ice.scale;
          spot.y = ice.y + Math.cos(a) * ICICLE_MID * ice.scale;
        } else if (prop) { spot.x = side * (30 - 26 * m.p); spot.y = -40 + 26 * m.p; }
        else if (limb === 'both') { spot.x = 0; spot.y = -44; }
        else {
          rig.where(limb === 'L' ? 'handL' : 'handR', spot);
          // the last stretch flies as the big hand: the ring stays on it
          const to = rig.body.poses[limb === 'L' ? 'hitL' : 'hitR'].blow;
          if (!to || m.left > 0.14) { ringX = spot.x; ringY = spot.y; } else {
            const k = Math.min(1, 1 - m.left / 0.13) ** 2;
            spot.x = ringX + (to[0] - ringX) * k;
            spot.y = ringY + (to[1] - ringY) * k;
          }
        }
        toScreen(spot.x, spot.y + (prop || limb === 'both' ? 0 : -3), seat);
        // no part of it leaves the screen, and as it closes it comes to rest on the hand
        const pad = ringReach(r, m.p);
        signs.ring(c, Math.max(pad, Math.min(frame.w - pad, seat.x)), seat.y, r, m);
        if (tier === 7 && !rig.body.cells.ventOn && m.real && m.left < 0.6 && rig.where('head', spot)) {
          // the gem of his crown, lit
          toScreen(spot.x, spot.y - 26, seat);
          c.globalCompositeOperation = 'lighter';
          c.drawImage(hot, seat.x - 60, seat.y - 60, 120, 120);
          c.globalCompositeOperation = 'source-over';
          c.drawImage(crystals[0]!, seat.x - 21, seat.y - 21, 42, 42);
        }
      }
    }
    if (v.act === 'opening') {
      if (v.opening === 'dial') {
        toScreen(0, -44, seat);
        signs.dial(c, seat.x, seat.y, Math.min(84, frame.figure * 0.21), v.dial, clock);
      }
      for (let i = 0; i < v.cores.length; i++) {
        const core = v.cores[i]!;
        if ((v.opening !== 'cores' && !(v.opening === 'beard' && hasBody())) || !rig.where(core.spot, spot)) { spot.x = core.x * rig.body.size[0]; spot.y = core.y * rig.body.size[0]; }
        toScreen(spot.x, spot.y, seat);
        const slot = shown[core.id % shown.length]!;
        const edge = CORE_BIG / 2;
        slot.id = core.id; slot.big = core.big; slot.at = clock;
        slot.x = Math.max(edge, Math.min(frame.w - edge, seat.x));
        slot.y = seat.y;
        signs.core(c, slot.x, slot.y, core.age, core.left, core.big, core.need, clock);
      }
    }
    if (v.act === 'finish') {
      heartAt(spot);
      toScreen(spot.x, spot.y, seat);
      const arc = Math.min(150, frame.w * 0.36, frame.h - seat.y - 36);
      if (v.since > 0.5) {
        c.globalAlpha = Math.min(1, (v.since - 0.5) * 3);
        signs.arc(c, seat.x, seat.y, arc, v.needle, v.green, v.held, clock);
        c.globalAlpha = 1;
      }
      loose.needle = v.needle; loose.x = seat.x; loose.y = seat.y;
      if (swing.on) return; // one hammer at a time: the one that broke the plate is still there
      // the hammer goes up and grows while you hold
      grip += ((v.held ? 1 : 0) - grip) * (v.held ? 0.07 : 0.2);
      const len = 120 + 140 * grip;
      // all of it on the screen, over his shoulder
      const x = Math.min(frame.w - len * 1.06, seat.x + 10);
      const y = seat.y - 44 - len * 0.41;
      const back = 0.62 + 0.16 * grip + calmOf(calm, grip * Math.sin(clock * 38) * 0.012);
      drawHot(x, y, len, grip);
      drawHammer(x, y, 1, len, back, 0, Math.min(1, Math.max(0, (v.since - 0.5) * 5)));
      arm.up = true; arm.x = x; arm.y = y; arm.len = len; arm.back = back;
    } else if (v.done?.won && !opened && loose.needle !== null) {
      // where you let go, until the hammer is down
      signs.arc(c, loose.x, loose.y, Math.min(150, frame.w * 0.36, frame.h - loose.y - 36), loose.needle, v.green, true, clock);
    }
  }

  const sealSpot = { x: 0, y: 0 };
  function seal(i: number): { x: number; y: number } {
    sealSpot.x = frame.thumbX + (i - 1) * Math.min(112, frame.w * 0.29);
    sealSpot.y = frame.thumbY - (i === 1 ? 14 : 0);
    return sealSpot;
  }
  function worn(i: number): { x: number; y: number } | null {
    if (!hasBody() || !rig.where(`seal${i + 1}`, spot)) return null;
    toScreen(spot.x, spot.y, seat);
    return seat;
  }

  function flying(dt: number, over: boolean): void {
    if (!over) {
      // dust lies behind the signs
      for (const p of puffs) {
        if (p.t >= 0.8) continue;
        p.t += dt;
        const k = Math.min(1, p.t / 0.8); // past its end the alpha would be refused and the last one used
        p.x += p.vx * dt * (1 - k);
        const s = p.s * (0.6 + k);
        c.globalAlpha = (1 - k) * 0.7;
        if (dust) c.drawImage(dust, p.x + cam.x - s / 2, p.y + cam.y - s * 0.55 - k * 14, s, s * 0.8);
      }
      c.globalAlpha = 1;
      return;
    }
    for (const s of shocks) {
      if (s.t >= 0.34) continue;
      s.t += dt;
      const k = Math.min(1, s.t / 0.34);
      c.globalAlpha = (1 - k) * 0.8;
      c.beginPath();
      c.ellipse(s.x, s.y, s.r * (0.3 + k), s.r * (0.3 + k) * s.flat, 0, 0, TAU);
      c.lineWidth = 9 * (1 - k) + 1;
      c.strokeStyle = '#fff4dc';
      c.stroke();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'lighter';
    for (const f of flares) {
      if (f.t >= 0.24) continue;
      f.t += dt;
      const k = Math.min(1, f.t / 0.24);
      const s = f.r * 2 * (0.75 + k * 0.5);
      c.globalAlpha = 1 - k;
      if (flare) c.drawImage(flare, f.x - s / 2, f.y - s / 2, s, s);
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    for (const list of [chips, gems]) {
      const pics = list === chips ? shards : crystals;
      for (const p of list) {
        if (p.t >= p.life) continue;
        p.t += dt;
        p.vy += 1250 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
        if (list === gems && p.y > frame.feet + cam.y + 24 && p.vy > 0) {
          p.vy *= -0.42;
          p.vx *= 0.6;
          p.va *= 0.5;
          p.y = frame.feet + cam.y + 24;
        }
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.a);
        c.globalAlpha = Math.max(0, Math.min(1, (p.life - p.t) * 4));
        c.drawImage(pics[p.pic]!, -p.s / 2, -p.s / 2, p.s, p.s);
        c.restore();
      }
    }
    for (const n of hits) {
      if (n.t >= 0.7) continue;
      n.t += dt;
      const k = Math.min(1, n.t / 0.7);
      const pop = calm() ? 1 : k < 0.14 ? 0.6 + k * 4.6 : 1.25 - Math.min(0.25, (k - 0.14) * 2);
      const size = (n.big ? 62 : 46) * pop;
      const text = String(n.n);
      const s = size / 76;
      let wide = 0;
      for (const ch of text) wide += (numbers[+ch]!.width - 14) * s;
      let x = Math.max(6, Math.min(frame.w - wide - 6, n.x - wide / 2));
      const y = n.y - 34 * (1 - (1 - k) * (1 - k)) - size;
      c.globalAlpha = Math.min(1, (1 - k) * 3);
      for (const ch of text) {
        const pic = numbers[+ch]!;
        c.drawImage(pic, x, y, pic.width * s, size);
        x += (pic.width - 14) * s;
      }
    }
    c.globalAlpha = 1;
  }

  function weather(dt: number, last: boolean): void {
    if (calm() || !air) return;
    if (last) {
      // the end is near: sparks rise from the floor
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 18; i++) {
        const k = (clock * (0.22 + (i % 5) * 0.05) + i * 0.137) % 1;
        const s = 9 + (i % 4) * 5;
        c.globalAlpha = 0.95 * Math.sin(k * Math.PI);
        c.drawImage(hot, ((i * 61) % 97) / 97 * frame.w + Math.sin(clock * 2 + i * 2) * 14 - s / 2, frame.h * (0.98 - k * 0.9) - s / 2, s, s * 1.5);
      }
      c.globalCompositeOperation = 'source-over';
    }
    if (place.shines) c.globalCompositeOperation = 'lighter';
    const streak = place.weather === 'streak';
    for (let i = 0; i < MOTES; i++) {
      const m = motes[i]!;
      m.x = (m.x + place.vx * m.k * dt + 1.2) % 1.2;
      m.y = (m.y + place.vy * m.k * dt + 1.1) % 1.1;
      const s = place.size * m.k;
      const x = (m.x - 0.1 + Math.sin(clock * m.k + i) * place.sway) * frame.w + cam.x * 1.3;
      const y = (m.y - 0.05) * frame.h;
      c.globalAlpha = 0.75 * m.k;
      if (streak) c.drawImage(air, x, y, s, s * 0.09);
      else c.drawImage(air, x - s / 2, y - s / 2, s, s);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  function camera(real: number, v: DuelView | null): void {
    const finish = v?.act === 'finish' || (v?.done?.won && !ended && !fin.on);
    // for the last blow it goes close, then back again so that the crystal has the room over his head
    const want = finish && !calm() ? 1.18 : fin.on && !ended ? (frame.wide ? 0.8 : 0.9) : 1;
    zoom += (want - zoom) * (1 - Math.exp(-real * (finish ? 3 : 6)));
    punch *= Math.exp(-real * 11);
    if (clock - leanAt > 0.3) leanTo = 0;
    lean += (leanTo - lean) * (1 - Math.exp(-real * 15));
    endK += ((ended ? 1 : 0) - endK) * (calm() ? 1 : 1 - Math.exp(-real * 5.5));
    let dx = lean;
    let dy = 0;
    if (quakeFor > 0) {
      quakeFor -= real;
      const k = Math.max(0, quakeFor / 0.32);
      dx += Math.sin(clock * 78) * quake * k * k;
      dy += Math.cos(clock * 93) * quake * k * k * 0.8;
      if (quakeFor <= 0) quake = 0;
    }
    // at the end he sits above the stone with the prizes, or beside it
    const small = frame.wide ? 1 : Math.min(0.8, (frame.h * 0.5 - (fin.on ? 8 : 30)) / (frame.figure * (rig.body.size[1] + (fin.on ? 18 : 0)) / 100));
    cam.k = zoom * (1 + punch) * (1 + (small - 1) * endK);
    // he sways: near as you are, the middle between his head and his heart stays in the middle
    const near = finish && !frame.wide && rig.where('head', spot) ? spot.x * unit() * 0.5 : 0;
    centre += (near - centre) * (1 - Math.exp(-real * 5));
    cam.x = dx - centre + (frame.wide ? (frame.w * 0.24 - frame.x) * endK : 0);
    // in the last blow the eye goes to his heart, so his feet sink a little
    cam.y = dy + (zoom > 1 ? (zoom - 1) * frame.figure * 0.3 : (zoom - 1) * frame.h * 0.24) + (frame.wide ? 0 : (frame.h * 0.5 - frame.feet) * endK);
    const ox = (OVER_W - 1) * frame.w / 2 + frame.x;
    const oy = (OVER_H - 1) * frame.h / 2 + frame.feet;
    // he may step back further than the painted room reaches: it never shows its edge
    const floor = Math.max(0.82, cam.k);
    room.ground.style.transform = `translate(${(frame.x + cam.x - floor * ox).toFixed(2)}px, ${(frame.feet + cam.y - floor * oy).toFixed(2)}px) scale(${floor.toFixed(4)})`;
    const far = 1 + (floor - 1) * (floor > 1 ? 0.55 : 0.8);
    room.back.style.transform = `translate(${(frame.x + cam.x * 0.6 - far * ox).toFixed(2)}px, ${(frame.feet + cam.y * 0.85 - far * oy).toFixed(2)}px) scale(${far.toFixed(4)})`;
  }

  const scene: Scene = {
    canvas, room, frame,
    get rig() { return rig; },
    get stop() { return stop; },
    get hammerHeld() { return grip; },
    resize(w, h) {
      if (!w || !h) return;
      const wide = w > h;
      const [sw, sh] = rig.body.size;
      frame.w = w; frame.h = h; frame.wide = wide;
      frame.x = w / 2;
      frame.feet = h * (wide ? 0.9 : FEET);
      frame.figure = 100 * Math.min((wide ? h * 0.8 : Math.min(h * 0.64, h * 0.82 - UNDER_BAR)) / sh, (wide ? w * 0.5 : w * 0.965) / sw);
      frame.thumbX = w / 2;
      frame.thumbY = wide ? h - 78 : Math.min(h - 88, h * 0.86);
      frame.floorY = Math.min(frame.feet + 6, h - BAND_H / 2 - 4);
      dpr = Math.min(2.25, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      for (const r of [room.back, room.ground]) {
        r.style.width = `${w * OVER_W}px`;
        r.style.height = `${h * OVER_H}px`;
      }
      scene.paint();
    },
    paint() {
      if (tier) paintRoom(room, tier, frame.w, frame.h, frame.x, frame.feet, frame.figure * (rig.body.size[0] / 100));
    },
    prepare(next, img) {
      hammer = img;
      const body = bodyFor(next);
      rig = createRig(body, { tier: next, calm });
      // his hurt is shown when the hammer lands, a swing after the tap
      actor = createActor(rig, calm() ? 0 : SWING + LAG, calm);
      signs ??= createSigns();
      if (!numbers.length) numbers = digits();
      if (tier !== next) {
        tier = next;
        look = lookOf(next);
        place = placeOf(next);
        glow = softLight('#ffffff');
        hot = softLight(look.breath);
        sealLight = tier === 3 ? SEAL_HUES.map((hue) => softLight(hue)) : [];
        air = bakeWeather(place);
        flare = bakeFlare(look.hue);
        dust = bakeDust(place.floor[0]);
        shards = look.chips.map(shard);
        crystals = [look.hue, look.light, '#fff4dc'].map((ink) => bakeCrystal(ink));
        pile = crystals.slice(0, 2);
        heartPic = bakeCrystal(look.light, 256);
        ray = bakeRay(look.light);
        wounds.prepare(look.breath, tier);
      }
      star ??= bakeStar();
      scene.clear();
      scene.resize(frame.w, frame.h);
    },
    strike(x, y, weight, damage) {
      toScreen(x, y, seat);
      blow(seat.x, seat.y, weight, damage);
    },
    strikeHeart(clean, loot, beat) {
      fin.clean = clean;
      fin.score = scoreOf(clean, hasBody());
      fin.loot = loot;
      fin.beat = beat;
      heartAt(spot);
      scene.strike(spot.x, spot.y, 'finish', 0);
    },
    strikeCore(id, weight, damage) {
      const s = shown.find((k) => k.id === id);
      if (s) blow(s.x, s.y, weight, damage);
      else scene.strike(0, -44, weight, damage);
    },
    hurt() { shake(4); },
    hush() { for (const n of hits) n.t = 9; },
    stomp(power, side = 0) {
      const x = frame.x + side * frame.figure * 0.3;
      puff(x, frame.feet + 4, power);
      shock(x, frame.feet + cam.y, 90 * power, 0.24);
      shake(4 + 6 * power);
    },
    step(side) {
      leanTo = calmOf(calm, -side * 30);
      leanAt = clock;
    },
    touch(x, y) {
      touched = true;
      // the bar has to fit round the thumb
      touchX = Math.max(80, Math.min(frame.w - 80, x));
      touchY = Math.max(frame.h * 0.5, Math.min(frame.h - 40, y));
      rig.look((x - frame.x) / (frame.w / 2), (y - frame.h * 0.4) / (frame.h / 2));
    },
    coreAt(x, y) {
      let best = -1;
      let least = 54;
      for (const s of shown) {
        if (s.id < 0 || clock - s.at > 0.05) continue;
        const d = Math.hypot(s.x - x, s.y - y) - (s.big ? 8 : 0);
        if (d < least) [least, best] = [d, s.id];
      }
      return best;
    },
    sealAt(x, y) {
      let best = -1;
      let least = 52;
      for (let i = 0; i < 3; i++) {
        const p = seal(i);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < least) [least, best] = [d, i];
      }
      if (best >= 0) return best;
      // the seal she wears herself is as good an answer
      least = 40;
      for (let i = 0; i < 3; i++) {
        const p = worn(i);
        const d = p ? Math.hypot(p.x - x, p.y - y) : least;
        if (d < least) [least, best] = [d, i];
      }
      return best;
    },
    seals: () => [0, 1, 2].map((i) => { const p = worn(i); return p && { x: p.x, y: p.y }; }),
    cores: () => shown.filter((s) => s.id >= 0 && clock - s.at < 0.05).map(({ id, x, y }) => ({ id, x, y })),
    enter(n, l, d) { near = n; lit = l; dark = d; },
    open() {
      if (swing.weight === 'finish') swing.on = false;
      opened = fin.on = true;
      if (!fin.over) settle();
    },
    ending(on) { ended = on; },
    clear() {
      t = 0; stop = 0; quake = quakeFor = 0; near = 1; lit = dark = veil = shadeNow = 0; opened = ended = false; endK = 0; punch = 0; lean = leanTo = centre = 0;
      wounds.clear(); knock.tilt = knock.v = knock.give = 0; blast.t = 9;
      zoom = 1; grip = 0; arm.up = false; loose.needle = null; beamNow = 0; floorHit = 0; swing.on = false; touched = false;
      fin.on = fin.open = fin.top = fin.sat = fin.over = false; fin.t = fin.n = 0; fin.beat = null; actor.finale = null;
      fin.tilt = fin.push = fin.lift = fin.squash = fin.turn = 0; fin.small = 1; rig.sit(0);
      for (const p of prizes) p.t = 9;
      for (const s of shown) s.id = -1;
      for (const list of [chips, gems, shocks, flares, puffs, hits]) for (const p of list) p.t = 9;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
    },
    draw(dt, real, v) {
      clock += real;
      realNow = real;
      stop = Math.max(0, stop - real);
      finale(dt);
      recoil(dt);
      camera(real, v);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalAlpha = 1;
      c.clearRect(0, 0, frame.w, frame.h);
      const m = v?.move;
      veil += ((v?.veil ? 1 : 0) - veil) * (1 - Math.exp(-real * 5));
      if (v) actor.play(v);
      else rig.pose('idleA', 300);
      // the floor is struck even when you have left it
      if (v?.act === 'string' && m?.move.verb === 'dodge' && m.left <= 0 && floorHit !== m.id) {
        floorHit = m.id;
        scene.stomp(1.1, m.move.side === 'left' ? -1 : m.move.side === 'right' ? 1 : 0);
      }
      drawTitan(v, dt);
      c.save();
      c.translate(frame.x + cam.x, frame.feet + cam.y);
      wounds.drawHeap(c, unit() * cam.k, dt, pile);
      c.restore();
      drawDim();
      flying(dt, false);
      weather(dt, v?.phase === 2 && !fin.on);
      if (v) {
        drawBeam(v, real);
        if (bare(v)) drawHeart(v);
        drawGem();
        if (fin.sat) drawStars(Math.min(1, (fin.t - fin.score.sit) * 5 + 0.2));
        drawSigns(v);
      }
      drawBlast(real);
      drawSwing(real);
      flying(stop > 0 ? 0 : real, true);
      drawPrizes(dt);
    },
  };
  return scene;
}
