/**
 * Legendary, "Forge": the lamps go out, the stone melts, and the hammer is cast and beaten in front of the
 * player. Paints its own room over the hall. Art: art/scene_legendary.py.
 */
import { hash } from '../../render/fxMath';
import './legendary.css';
import type { Paint } from '../skins/_kit';
import {
  COIN, createBits, createStills, DOT, hump, lightDisc, out, plate, put, seg, SHORT, smooth, SPARK, starBar, TAU, thud, turned,
  type CopyStage, type SceneModule,
} from './_props';

const POUR = 0.4;
const FULL = 1.7;
const BLOWS = [1.8, 2.3, 2.8] as const;
const STEAM = 3.0;
const PART = 3.3;
const STAMP = 4.0;
const END = 4.4;
/** Camera drop of the three blows, px. */
const DROP = [6, 9, 14] as const;

const NIGHT = 'rgba(14,6,4,0.72)';
const ROOM_W = 768;
const ROOM_H = 1366;
/** The dark middle of the arch in the room picture, as a part of its height: the skin stands before it. */
const ROOM_EYE = 0.4;
/** Mould, metal and hammer are drawn this wide, design px. */
const CAST = 330;
/** Side of the picture the running metal is put together in, and one design px in it. */
const FLOW = 640;
const FPX = FLOW / CAST;
/** The part of it the metal fills; only that much is painted. */
const BOX = { x: 144, w: 352, h: 520 } as const;
/** How far the stone travels up before it runs out into the spout. */
const LIFT = 214;

const COLORS = ['#ffb62e', '#fff0b4', '#ff7a14', '#8a3a06', '#e8c49a'] as const;

/** Behind the front of the metal, from its wide glow to its white crest: width in design px, colour. */
const LIP = [[40, 'rgba(255,214,96,0.22)'], [24, 'rgba(255,230,140,0.3)'], [14, 'rgba(255,240,180,0.45)'], [8, '#fff0b4']] as const;

/** The higher of two, rounded where they meet. */
const join = (a: number, b: number): number => {
  const h = Math.max(0, 0.05 - Math.abs(a - b)) / 0.05;
  return Math.max(a, b) + h * h * 0.0125;
};

/** How far down the gold has come at `x`, both in parts of the mould: gates, two tongues that merge to a pool, the grip. */
function front(t: number, x: number): number {
  const mid = x - 0.5;
  const down = 0.244 * smooth(seg(t, POUR + 0.12, POUR + 0.42));
  // the spout ends between the gates
  let y = Math.abs(mid) > 0.17 ? -0.1 : Math.abs(mid) > 0.075 ? down : Math.min(down, 0.17);
  const run = seg(t, POUR + 0.34, POUR + 0.94);
  if (run > 0) {
    const f = smooth(run);
    const wave = 0.006 * Math.sin(x * 23 + t * 7) + 0.004 * Math.sin(x * 41 - t * 9);
    // two heavy drops under the gates, the right one a little behind
    const drop = seg(run, mid > 0 ? 0.09 : 0, mid > 0 ? 0.9 : 0.8);
    const off = Math.abs((Math.abs(mid) - 0.115) / (0.055 + 0.08 * drop));
    if (drop > 0) y = join(y, 0.225 + 0.21 * (1 - (1 - drop) ** 2) - 0.13 * off ** 2.8 + wave);
    y = join(y, 0.15 + 0.36 * f + wave);
  }
  const grip = seg(t, POUR + 0.6, FULL);
  if (grip > 0) y = join(y, 0.33 + 0.52 * (0.35 * grip + 0.65 * smooth(grip)) - 0.036 * Math.abs(mid / 0.05) ** 2.6 + 0.004 * Math.sin(x * 50 + t * 11));
  return y;
}

/** The skin alone in the pose of the stage's portrait, red-hot: its own shape and relief, all in one heat. */
function hotSkin(s: CopyStage, px: number): HTMLCanvasElement | null {
  return plate(px, px, (g) => {
    const { module: skin, id } = s.skin;
    const [cx, cy, side] = skin.meta.view;
    const k = (px * 0.9) / side;
    g.translate(px / 2, px / 2);
    g.rotate(-0.16);
    g.scale(k, k);
    g.translate(-cx, -cy);
    const p: Paint = { ctx: g, id, meta: skin.meta, t: 0, squash: 1, flash: 0, ghost: true, still: true, spread: 1, down: 0, menu: true };
    try {
      skin.draw(p);
    } catch {
      return; // a skin whose art did not come: the plain hammer stays until the last blow
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-atop';
    const heat = g.createLinearGradient(0, px * 0.1, px * 0.3, px * 0.95);
    heat.addColorStop(0, '#ffd45c');
    heat.addColorStop(0.45, '#ff8a1c');
    heat.addColorStop(1, '#c23a06');
    g.fillStyle = heat;
    g.globalAlpha = 0.74;
    g.fillRect(0, 0, px, px);
  });
}

function build(s: CopyStage): ReturnType<SceneModule['build']> {
  const { ctx: c, u } = s;
  const room = s.sprite('scene/legendary_room');
  const mould = s.sprite('scene/legendary_mould');
  const gold = s.sprite('scene/legendary_pour');
  const ram = s.sprite('scene/legendary_ram');
  const melt = s.sprite('scene/legendary_geode');
  const steam = s.sprite('scene/legendary_steam');
  const coin = s.sprite('icon/coin');
  const amber = lightDisc('#ff8a1c');
  const warm = lightDisc('#ffb62e', '#fff0b4', 0.2);
  const bits = createBits(COLORS, s.lean, coin);
  const { x: hx, y: hy, size } = s.home;
  // the poured hammer after the first blow: the same picture gone from yellow to orange
  const orange = gold && plate(640, 640, (g) => {
    g.drawImage(gold, 0, 0, 640, 640);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(232,78,6,0.62)';
    g.fillRect(0, 0, 640, 640);
  });
  // the metal on its way is put together here, so that its bright lip ends where the mould does
  const flow = gold && plate(BOX.w, BOX.h, (g) => g.translate(-BOX.x, 0));
  const fg = flow?.getContext('2d') ?? null;
  const hot = hotSkin(s, Math.min(560, Math.round(size * 2)));
  let before = -1;
  let ended = false;
  let ember = 0;
  let coinAt = PART;
  /** Seconds since the name was struck. */
  let struck = -1;

  // ---------------------------------------------------------------- the room
  const scale = Math.max((s.h * 1.07) / ROOM_H, Math.min(s.w * 1.03, s.h * 0.62) / ROOM_W);
  const rw = ROOM_W * scale;
  const rh = ROOM_H * scale;
  const lowest = s.h * 1.03 - rh;
  const highest = -s.h * 0.03;
  const ry = Math.max(lowest, Math.min(highest, hy - rh * ROOM_EYE));

  // from the edge of the lit room outwards it gets dark
  const dusk = c.createLinearGradient(-rw / 2, 0, rw / 6, 0);
  dusk.addColorStop(0, 'rgba(14,6,4,0)');
  dusk.addColorStop(1, NIGHT);

  function forge(shift: number, k: number): void {
    if (k <= 0) return;
    c.globalAlpha = k;
    if (room) {
      const y = ry + shift;
      c.drawImage(room, hx - rw / 2, y, rw, rh);
      // wide screens: the wall goes on, mirrored, further from the fire
      for (const side of [-1, 1]) {
        for (let n = 1; hx + side * (n - 0.5) * rw * side < s.w + rw && n < 5; n++) {
          const left = hx + side * n * rw;
          if (left + rw / 2 < 0 || left - rw / 2 > s.w) continue;
          c.save();
          c.translate(left, 0);
          if (n % 2) c.scale(-1, 1);
          c.drawImage(room, -rw / 2, y, rw, rh);
          c.restore();
          c.save();
          c.translate(left, 0);
          c.scale(side, 1);
          c.fillStyle = n > 1 ? NIGHT : dusk;
          c.fillRect(-rw / 2 - 0.5, -s.h * 0.1, rw + 1, s.h * 1.2);
          c.restore();
        }
      }
    } else {
      c.fillStyle = '#190b07';
      c.fillRect(-s.w * 0.1, -s.h * 0.1, s.w * 1.2, s.h * 1.2);
    }
    c.globalAlpha = 1;
  }

  /** The fire below: always there, breathing slowly. */
  function fire(sway: number, k: number): void {
    const breath = 0.5 - 0.5 * Math.cos((sway / 3) * TAU);
    c.globalCompositeOperation = 'lighter';
    put(c, amber, hx, s.h * 1.02, Math.max(s.w * 1.7, 560 * u), 420 * u, k * (0.42 + 0.1 * breath));
    c.globalCompositeOperation = 'source-over';
  }

  // ---------------------------------------------------------------- the pour
  /** Put the gold together as far as it has got at `t`, with a thick bright lip along its front. */
  function run(g: CanvasRenderingContext2D, pic: CanvasImageSource, t: number): void {
    const FROM = 0.18;
    const STEPS = 40;
    const edge = (): void => {
      let px = FROM * FLOW;
      let py = front(t, FROM) * FLOW;
      g.moveTo(px, py);
      for (let i = 1; i <= STEPS; i++) {
        const x = (FROM + (i / STEPS) * (1 - 2 * FROM)) * FLOW;
        const y = front(t, x / FLOW) * FLOW;
        g.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        px = x;
        py = y;
      }
      g.lineTo(px, py);
    };
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(BOX.x, 0, BOX.w, BOX.h);
    g.lineJoin = 'round';
    const body = (): void => {
      g.beginPath();
      edge();
      g.lineTo((1 - FROM) * FLOW, -40);
      g.lineTo(FROM * FLOW, -40);
    };
    body();
    g.fillStyle = '#000';
    g.fill();
    g.beginPath();
    edge();
    g.strokeStyle = '#000';
    g.lineWidth = 10 * FPX;
    g.stroke();
    // the finished picture, only where the metal is: its rim gone to orange, and behind that the bright lip
    g.globalCompositeOperation = 'source-in';
    g.drawImage(pic, 0, 0, FLOW, FLOW);
    g.globalCompositeOperation = 'source-atop';
    g.lineWidth = 9 * FPX;
    g.strokeStyle = '#ff7d14';
    g.stroke();
    g.save();
    body();
    g.clip();
    g.drawImage(pic, 0, 0, FLOW, FLOW);
    g.beginPath();
    edge();
    for (let i = 0; i < LIP.length; i++) {
      const [wide, color] = LIP[i]!;
      g.lineWidth = wide * FPX;
      g.strokeStyle = color;
      g.stroke();
    }
    g.restore();
  }

  function casting(t: number, pan: number): void {
    const gone = seg(t, STEAM + 0.14, PART);
    if (gone >= 1) return;
    const w = CAST * u;
    const cy = hy + (1 - pan) * (s.h - hy + w * 0.52);
    const left = hx - w / 2;
    const top = cy - w / 2;
    const full = seg(t, POUR + 0.2, FULL);
    c.globalAlpha = 1 - gone;
    if (mould) c.drawImage(mould, left, top, w, w);
    c.globalAlpha = 1;
    if (t < POUR || gone > 0) return;
    // the metal's own light on the sand and the wood round it
    c.globalCompositeOperation = 'lighter';
    const heat = full * (1 - 0.5 * seg(t, BLOWS[0], BLOWS[1]) - 0.35 * seg(t, BLOWS[1], STEAM));
    put(c, amber, hx, cy - 20 * u, w * 1.25, w * 1.1, heat * 0.55);
    c.globalCompositeOperation = 'source-over';
    if (t < BLOWS[1] && gold) {
      const cool = seg(t, BLOWS[0], BLOWS[0] + 0.14);
      if (t < FULL) {
        if (fg && flow) {
          run(fg, gold, t);
          c.drawImage(flow, left + (BOX.x / FLOW) * w, top, (BOX.w / FLOW) * w, (BOX.h / FLOW) * w);
        } else c.drawImage(gold, left, top, w, w);
        // its light on the sand before it
        c.globalCompositeOperation = 'lighter';
        const down = smooth(seg(t, POUR + 0.12, POUR + 0.42));
        if (down < 0.6) put(c, warm, hx, top + front(t, 0.5) * w, 64 * u, undefined, 0.7);
        for (const side of [-1, 1]) put(c, amber, hx + side * 0.12 * w, top + (front(t, 0.5 + side * 0.12) + 0.02) * w, 110 * u, 70 * u, 0.6 * hump(t, POUR + 0.34, POUR + 1));
        put(c, amber, hx, top + (front(t, 0.5) + 0.02) * w, 90 * u, 80 * u, 0.6 * hump(t, POUR + 0.75, FULL + 0.05));
        c.globalCompositeOperation = 'source-over';
      } else {
        c.drawImage(gold, left, top, w, w);
      }
      if (orange && cool > 0) {
        c.globalAlpha = cool;
        c.drawImage(orange, left, top, w, w);
        c.globalAlpha = 1;
      }
    }
  }

  /** The stone: its seam burns, it is carried up as the camera sinks, and runs out into the spout. */
  function stone(t: number, pan: number): void {
    if (t >= FULL) return;
    const burn = smooth(seg(t, 0.02, 0.26));
    const run = seg(t, POUR, FULL - 0.15);
    const y = s.y - (LIFT + (s.y - hy) / u) * u * pan;
    const w = 236 * u * (1 - 0.24 * pan);
    const slump = smooth(run);
    const alive = 1 - seg(t, FULL - 0.24, FULL - 0.1);
    c.globalCompositeOperation = 'lighter';
    put(c, amber, hx, y, w * 1.75, undefined, burn * 0.6 * alive);
    c.globalCompositeOperation = 'source-over';
    // the stream from the stone to the spout, thinner as the stone runs out
    if (run > 0) {
      const top = y + w * 0.2;
      const end = hy - (CAST / 2 - 16) * u;
      const wide = (15 - 7 * run) * u * Math.min(1, alive * 2);
      const far = Math.min(1, run * 12);
      for (const [k, q] of [[1.5, '#c24a06'], [1, '#ffae22'], [0.4, '#fff3c4']] as const) {
        c.fillStyle = q;
        c.beginPath();
        c.moveTo(hx - wide * k * 1.3, top);
        c.quadraticCurveTo(hx - wide * k * 0.5, (top + end) / 2, hx - wide * k * (0.7 + 0.1 * Math.sin(t * 23)), top + (end - top) * far);
        c.lineTo(hx + wide * k * (0.7 + 0.1 * Math.sin(t * 19 + 1)), top + (end - top) * far);
        c.quadraticCurveTo(hx + wide * k * 0.5, (top + end) / 2, hx + wide * k * 1.3, top);
        c.fill();
      }
    }
    if (alive <= 0) return;
    const sx = 1 - 0.3 * slump - 0.36 * seg(t, 1.1, FULL - 0.1);
    const sy = 1 - 0.62 * slump;
    if (burn < 1) s.shell.whole(1, hx - s.x, y - s.y, w / (236 * u));
    if (melt) {
      c.globalAlpha = burn * alive;
      c.drawImage(melt, 0, 0, 512, 512, hx - (w * sx) / 2, y + w * 0.44 - w * 0.94 * sy, w * sx, w * sy);
      c.globalAlpha = 1;
    } else s.shell.whole(1, hx - s.x, y - s.y, (w / (236 * u)) * sx, (w / (236 * u)) * sy);
    // it goes to liquid from the inside
    c.globalCompositeOperation = 'lighter';
    put(c, warm, hx, y + w * (0.1 + 0.2 * slump), w * (0.5 + 0.5 * slump) * sx, w * sy * 0.8, slump * alive * 0.95);
    c.globalCompositeOperation = 'source-over';
  }

  // ---------------------------------------------------------------- hammer, steam, the finished piece
  /** Height of the great hammer above its work, design px. */
  function height(t: number): number {
    const [a, b, z] = BLOWS;
    if (t < 1.44) return 520;
    if (t < 1.71) return 520 - 300 * out(seg(t, 1.44, 1.66)) + 22 * seg(t, 1.66, 1.71);
    if (t < a) return 242 * (1 - seg(t, 1.71, a) ** 2);
    const next = t < b ? b : t < z ? z : 0;
    const last = t < b ? a : t < z ? b : z;
    const up = out(seg(t, last + 0.06, last + 0.26));
    if (!next) return 560 * smooth(seg(t, last + 0.07, last + 0.3));
    return t < next - 0.09 ? 250 * up + 14 * seg(t, next - 0.2, next - 0.09) : 264 * (1 - seg(t, next - 0.09, next) ** 2);
  }

  function great(t: number): void {
    const h = height(t);
    if (!ram || h >= 519) return;
    const w = 336 * u;
    // the picture's foot is at 95 % of its height; it lands on the lower edge of the hammer's head
    const foot = hy + 32 * u - h * u;
    const top = foot - w * 0.95;
    c.drawImage(ram, hx - w / 2, top, w, w);
    // the beam goes on above the picture
    if (top > -s.h * 0.1) c.drawImage(ram, 0, 4, 512, 6, hx - w / 2, -s.h * 0.1, w, top + s.h * 0.1 + 4 * u);
    // lit from below by what it strikes
    c.globalCompositeOperation = 'lighter';
    put(c, amber, hx, foot + 6 * u, 330 * u, 110 * u, 0.55 * (1 - h / 520));
    c.globalCompositeOperation = 'source-over';
  }

  function clouds(t: number): void {
    if (t <= STEAM || t >= PART + 0.55) return;
    const come = smooth(seg(t, STEAM, STEAM + 0.26));
    const part = smooth(seg(t, PART - 0.04, PART + 0.5));
    const fade = 0.8 * come * (1 - seg(t, PART + 0.1, PART + 0.55));
    for (const side of [-1, 1]) {
      const w = (330 + 150 * come + 90 * part) * u;
      turned(c, steam ?? warm, hx + side * (44 + 190 * part) * u, hy + (90 - 90 * come - 60 * part) * u, side * w, w, side * (0.5 - 0.5 * part), fade);
      turned(c, steam ?? warm, hx + side * (76 + 160 * part) * u, hy + (170 - 60 * come - 40 * part) * u, -side * w * 0.8, w * 0.8, side * 1.2, fade * 0.9);
    }
    // lit through by what is hot behind it
    c.globalCompositeOperation = 'lighter';
    put(c, amber, hx, hy + 50 * u, (420 + 200 * part) * u, 360 * u, fade * 0.5);
    c.globalCompositeOperation = 'source-over';
  }

  function stand(k: number): void {
    if (k <= 0) return;
    const w = 244 * u;
    const y = hy + size * 0.5 + 2 * u + (1 - k) * 40 * u;
    c.globalAlpha = k;
    if (melt) c.drawImage(melt, 0, 512, 512, 224, hx - w / 2, y - w * 0.145, w, w * 0.4375);
    c.globalAlpha = 1;
  }

  function piece(t: number, sway: number, copy: number): void {
    if (t < BLOWS[1]) return;
    const show = seg(t, STEAM + 0.1, PART);
    // three heats: the first has gone with the plain hammer, this one fades into the skin's own colours
    const heat = (1 - seg(t, BLOWS[2], BLOWS[2] + 0.5));
    if (show > 0) {
      const breath = 0.5 - 0.5 * Math.cos((sway / 3) * TAU);
      c.globalCompositeOperation = 'lighter';
      put(c, amber, hx, hy + 10 * u, 470 * u, 440 * u, show * (0.5 + 0.12 * breath));
      put(c, warm, hx, hy, 300 * u, 300 * u, 0.35 * show);
      c.globalCompositeOperation = 'source-over';
      bits.draw(c, true);
      stand(show);
    }
    const turn = copy < 0 ? smooth(seg(t, PART, STAMP)) : 1;
    const face = Math.cos(turn * TAU);
    const lift = -10 * u * Math.sin(turn * Math.PI);
    c.save();
    c.translate(hx, hy + lift);
    if (turn > 0 && turn < 1) c.scale(Math.sign(face || 1) * Math.max(0.07, Math.abs(face)), 1);
    if (t >= BLOWS[2] || !hot) s.skin.draw(0, 0, size, copy >= 0 ? sway : t < PART ? 0 : sway);
    if (hot && heat > 0) {
      c.globalAlpha = heat;
      c.drawImage(hot, -size / 2, -size / 2, size, size);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.26 * heat;
      c.drawImage(hot, -size / 2, -size / 2, size, size);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
    }
    c.restore();
    if (copy < 0) return;
    // the new one comes down hot and melts into the one that stands there
    const k = seg(copy, 0.55, 1.02);
    if (k > 0 && k < 1) {
      const y = hy - 200 * u * (1 - k * k);
      const w = size * (0.72 + 0.28 * k);
      c.globalAlpha = Math.min(1, k * 5) * (1 - seg(k, 0.82, 1));
      if (hot) c.drawImage(hot, hx - w / 2, y - w / 2, w, w);
      c.globalAlpha = 1;
    }
    const flare = thud(copy, 1.0, 0.45);
    c.globalCompositeOperation = 'lighter';
    put(c, warm, hx, hy, size * (1.1 + 0.5 * (1 - flare)), undefined, flare * 0.8);
    c.globalCompositeOperation = 'source-over';
    // gone when the words come with their own row of stars
    starBar(s, smooth(seg(copy, 1.02, 1.3)), seg(copy, 0.6, 0.8) * (1 - seg(copy, SHORT - 0.22, SHORT)), '#ffb62e');
  }

  /** Everything at one moment, without what flies about. */
  function picture(t: number, sway: number, copy = -1): void {
    // one lamp after another
    s.dim(0.32 * seg(t, 0, 0.08) + 0.32 * seg(t, 0.1, 0.18) + 0.3 * seg(t, 0.2, 0.28));
    const jolt = s.reduced ? 0 : BLOWS.reduce((n, at, i) => (t < at || t > at + 0.24 ? n : n + DROP[i]! * Math.cos((t - at) * 30) * (1 - (t - at) / 0.24)), 0)
      + (struck > 0 && !ended && !s.short ? 4 * Math.cos((struck - 0.1) * 30) * thud(struck, 0.1, 0.24) : 0);
    s.camera(jolt * u, 1);
    const pan = smooth(seg(t, 0.1, 0.52));
    const lit = smooth(seg(t, 0.24, 0.5));
    // while the metal glows it is the brightest thing there is; the room comes back with the steam
    forge((1 - pan) * 14 * u, lit * (0.5 + 0.5 * smooth(seg(t, STEAM, PART + 0.2))));
    fire(sway, lit);
    casting(t, pan);
    stone(t, pan);
    piece(t, sway, copy);
    great(t);
    clouds(t);
    // the first blow whitens the metal, never the screen
    c.globalCompositeOperation = 'lighter';
    BLOWS.forEach((at, i) => put(c, warm, hx, hy + 20 * u, (330 + 60 * i) * u, (190 + 40 * i) * u, thud(t, at, 0.3) * 0.9));
    c.globalCompositeOperation = 'source-over';
  }

  const stills = s.reduced ? createStills(s, (t) => picture(t, 0), [[0, 1.4], [0.9, 2.62], [1.8, 5]]) : null;

  function beats(t: number): void {
    const hits = (at: number): boolean => before < at && t >= at;
    if (hits(POUR) && !s.short) s.sound('skinLegendary');
    BLOWS.forEach((at, i) => {
      if (!hits(at)) return;
      s.buzz(26 + i * 14);
      for (let n = 0; n < (s.lean ? 14 : 30); n++) {
        const side = n % 2 ? 1 : -1;
        const a = 0.1 + 1.15 * hash(n * 3 + i);
        const v = (260 + 420 * hash(n + i * 40)) * u;
        bits.add(SPARK, hx + side * (40 + 90 * hash(n + 5)) * u, hy + 30 * u, side * Math.cos(a) * v, -Math.sin(a) * v, 0.5 + 0.45 * hash(n + 11), (1.6 + 1.6 * hash(n + 2)) * u, n % 3, 1150 * u, 0.5, hy + 190 * u);
      }
    });
    if (t > POUR && t < FULL) {
      // spatter where the stream lands
      if (Math.floor(t * 40) !== Math.floor(before * 40)) {
        const n = Math.floor(t * 40);
        bits.add(SPARK, hx, hy - (CAST / 2 - 20) * u, (hash(n) - 0.5) * 300 * u, -(80 + 190 * hash(n + 1)) * u, 0.4, 1.8 * u, n % 3, 900 * u);
      }
    }
    if (t > 0.5) {
      while (ember < t) {
        ember = Math.max(ember, t - 0.2) + (s.lean ? 0.22 : 0.11);
        const n = Math.round(ember * 60);
        bits.add(DOT, hx + (hash(n) - 0.5) * Math.min(s.w, 460 * u), s.h * (0.78 + 0.2 * hash(n + 1)), (hash(n + 2) - 0.5) * 34 * u, -(60 + 80 * hash(n + 3)) * u, 2.4, (1.6 + 2 * hash(n + 4)) * u, n % 3);
      }
    }
    if (t > PART && !s.short) {
      const every = t < END ? (s.lean ? 0.07 : 0.032) : 0.34;
      while (coinAt < t) {
        coinAt = Math.max(coinAt, t - 0.2) + every;
        const n = Math.round(coinAt * 200);
        bits.add(COIN, hx + (hash(n) - 0.5) * Math.min(s.w * 1.05, 440 * u), -20 * u, 0, (150 + 130 * hash(n + 1)) * u, 1.7, (15 + 12 * hash(n + 2)) * u, 0, 330 * u);
      }
    }
  }

  /** The stage writes the name once the scene is over: when it appears, it is struck into its plate with one blow. */
  function strike(dt: number): void {
    if (struck < 0) {
      const root = s.dom.parentElement;
      const name = root?.querySelector<HTMLElement>('[data-testid="vault-result-name"]');
      if (!root || !name?.offsetWidth) return;
      struck = 0;
      if (ended || s.reduced || s.short) return;
      // one look at where it stands, for the sparks
      const at = name.getBoundingClientRect();
      const from = s.ctx.canvas.getBoundingClientRect();
      const y = at.top + at.height / 2 - from.top;
      name.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(1.5)', opacity: 1, offset: 0.3 }, { transform: 'scale(0.96)', opacity: 1, offset: 0.62 }, { transform: 'none', opacity: 1 }],
        { duration: 210, easing: 'ease-in' });
      s.buzz([20, 30, 40]);
      for (let n = 0; n < 22; n++) {
        const side = n % 2 ? 1 : -1;
        bits.add(SPARK, at.left - from.left + at.width / 2 + side * at.width * 0.5, y, side * (90 + 260 * hash(n)) * u, -(60 + 280 * hash(n + 9)) * u, 0.55, 2 * u, n % 3, 1000 * u);
      }
    }
    struck += dt;
  }

  return {
    frame(clock, dt) {
      if (stills) {
        if (before < 0) s.sound('skinLegendary');
        before = clock;
        stills(clock);
        return;
      }
      const copy = s.short ? (ended ? Math.max(clock, SHORT) : clock) : -1;
      // the short form: the lamps, one blow, the steam
      const t = !s.short ? (ended ? Math.max(clock, END) : clock) : copy < 0.16 ? BLOWS[2] - 0.16 + copy : BLOWS[2] + (copy - 0.16) * 1.25 + 0.9 * seg(copy, 0.5, 1);
      picture(t, clock, copy);
      if (before < 0 && s.short) { s.sound('skinLegendary'); before = t - 0.01; }
      beats(t);
      before = t;
      bits.step(dt);
      c.globalCompositeOperation = 'lighter';
      bits.draw(c, false);
      c.globalCompositeOperation = 'source-over';
      if (clock >= (s.short ? SHORT : STAMP)) strike(dt);
    },
    finish() {
      ended = true;
      before = Math.max(before, 90);
      bits.clear();
      ember = 0;
      coinAt = 0;
    },
    dispose() {
      bits.clear();
    },
  };
}

const legendary: SceneModule = {
  rarity: 'LEGENDARY',
  seconds: STAMP, // the name is struck when the stage writes it: 4.4 s with that
  shortSeconds: SHORT,
  skinAt: PART,
  assets: ['scene/legendary_room', 'scene/legendary_mould', 'scene/legendary_pour', 'scene/legendary_ram', 'scene/legendary_geode', 'scene/legendary_steam'],
  build,
};
export default legendary;
