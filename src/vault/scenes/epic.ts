/**
 * Epic, "Geode": something alive is in there and wants out. Three blows from inside, a held breath in the
 * dark, then the stone falls apart and crystals grow out of it round the skin. Art: art/scene_epic.py.
 */
import { easeOutBack, hash } from '../../render/fxMath';
import {
  CHIP, createBits, createStills, DOT, hump, lightDisc, out, plate, PUFF, put, seg, SHORT, smooth, starBar, TAU, thud, turned,
  type CopyStage, type Pic, type SceneModule,
} from './_props';

const BLOWS = [0.5, 0.9, 1.2] as const;
const QUIET = 1.5;
const OPEN = 1.7;
const RISE = 2.1;
const END = 2.7;

/** Where each blow lands inside the shell, in design px from the middle of the stone. The third sits on the carved seam. */
const HIT = [{ x: -52, y: -18 }, { x: 50, y: 6 }, { x: 1, y: -40 }] as const;
/** The cracks a blow leaves: how wide each opens at its root, then its corners. All end well inside the outline. */
const CRACKS: ReadonlyArray<ReadonlyArray<readonly number[]>> = [
  [[6, -52, -18, -64, -33, -57, -47, -62, -58], [6, -52, -18, -39, -7, -42, 12, -31, 27, -37, 45], [4.4, -52, -18, -65, -11, -74, 5], [3, -42, 12, -52, 17, -58, 27], [2.4, -39, -7, -29, -10, -23, -5]],
  [[6, 50, 6, 39, -13, 47, -33, 40, -55], [5.4, 50, 6, 64, 17, 61, 34, 70, 45], [6, 50, 6, 35, 21, 40, 42, 28, 60], [3, 61, 34, 51, 42, 50, 52], [2.4, 47, -33, 57, -40, 60, -49]],
  [[6.6, 1, -40, 7, -52, -4, -74, 5, -84], [7.6, 1, -40, -9, -19, 1, 19, -6, 50, 7, 79], [3.2, -9, -19, 6, -11, 14, -15, 25, -5], [3.2, 1, 19, 15, 24, 21, 36], [2.8, -6, 50, -18, 55, -23, 66], [2.8, 7, -52, 19, -59, 29, -56]],
];
/** Picture dots in one design px of a painted crack: as fine as the picture of the stone. */
const FINE = 2.4;

/** One crack as points along it: x, y, how far each lip lies from the middle there, and the way across. */
interface Crack {
  n: number;
  at: Float32Array;
}

/** Break the straight lines between the corners at random and let the gap close towards the tip. */
function split(line: readonly number[], seed: number): Crack {
  const PARTS = line[0]! < 4 ? 2 : 4; // a hair of a crack bends less often
  const n = ((line.length - 1) / 2 - 1) * PARTS + 1;
  const at = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const k = Math.min(Math.floor(i / PARTS), (line.length - 1) / 2 - 2);
    const q = i / PARTS - k;
    const [ax, ay, bx, by] = [line[1 + k * 2]!, line[2 + k * 2]!, line[3 + k * 2]!, line[4 + k * 2]!];
    const long = Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(ay - by) / long, (bx - ax) / long];
    const off = q === 0 || q === 1 ? 0 : (hash(seed + i * 5) - 0.5) * Math.min(5, long * 0.26);
    const slip = q === 0 || q === 1 ? 0 : (hash(seed + i * 11) - 0.5) * 0.16;
    const open = (line[0]! / 2) * (1 - i / (n - 1)) ** 0.75;
    at.set([ax + (bx - ax) * (q + slip) + nx * off, ay + (by - ay) * (q + slip) + ny * off, open * (0.55 + 0.9 * hash(seed + i * 3)), open * (0.55 + 0.9 * hash(seed + i * 7)), nx, ny], i * 6);
  }
  return { n, at };
}

/** The gap as an outline, `grown` of its length long; `wide` scales it, `dx`, `dy` move it. Adds to the path. */
function gap(g: CanvasRenderingContext2D, { n, at }: Crack, grown: number, wide = 1, dx = 0, dy = 0): void {
  const far = grown * (n - 1);
  const last = Math.min(n - 2, Math.floor(far));
  if (far <= 0) return;
  const q = far - last;
  const o = last * 6;
  // the lips close towards wherever the tip has got to
  const shut = (i: number): number => wide * Math.min(1, (far - i) / 3);
  g.moveTo(at[0]! + dx, at[1]! + dy);
  for (let i = 0; i <= last; i++) {
    const k = i * 6;
    const w = at[k + 2]! * shut(i);
    g.lineTo(at[k]! + at[k + 4]! * w + dx, at[k + 1]! + at[k + 5]! * w + dy);
  }
  g.lineTo(at[o]! + (at[o + 6]! - at[o]!) * q + dx, at[o + 1]! + (at[o + 7]! - at[o + 1]!) * q + dy);
  for (let i = last; i >= 0; i--) {
    const k = i * 6;
    const w = at[k + 3]! * shut(i);
    g.lineTo(at[k]! - at[k + 4]! * w + dx, at[k + 1]! - at[k + 5]! * w + dy);
  }
  g.closePath();
}

/** One blow's cracks, painted once: the cut in the stone, the violet light in it, and its white-hot heart, its ember. */
interface Cut {
  lines: Crack[];
  x: number;
  y: number;
  w: number;
  h: number;
  stone: Pic;
  light: Pic;
  heart: Pic;
  /** What still glows at the bottom when the light has gone. */
  ember: Pic;
}

function carve(i: number): Cut {
  const lines = CRACKS[i]!.map((line, k) => split(line, i * 97 + k * 31 + 3));
  const xs = CRACKS[i]!.flatMap((line) => line.filter((_, k) => k % 2 === 1));
  const ys = CRACKS[i]!.flatMap((line) => line.filter((_, k) => k > 0 && k % 2 === 0));
  const [x, y] = [Math.min(...xs) - 18, Math.min(...ys) - 18];
  const [w, h] = [Math.max(...xs) + 18 - x, Math.max(...ys) + 18 - y];
  const sheet = (paint: (g: CanvasRenderingContext2D) => void): Pic => plate(w * FINE, h * FINE, (g) => {
    g.scale(FINE, FINE);
    g.translate(-x, -y);
    paint(g);
  });
  const fill = (g: CanvasRenderingContext2D, color: string, wide = 1, dx = 0, dy = 0): void => {
    g.fillStyle = color;
    g.beginPath();
    for (const line of lines) gap(g, line, 1, wide, dx, dy);
    g.fill();
  };
  /** Only its blurred shadow is seen: the shape itself lies outside the sheet. */
  const blur = (g: CanvasRenderingContext2D, color: string, soft: number, wide = 1, dx = 0, dy = 0): void => {
    g.save();
    g.shadowColor = color;
    g.shadowBlur = soft * FINE;
    g.shadowOffsetX = 1000 * FINE;
    fill(g, '#000', wide, dx - 1000, dy);
    g.restore();
  };
  return {
    lines, x, y, w, h,
    stone: sheet((g) => {
      // the stone darkens towards the gap, its lower right lip catches the lamp
      blur(g, 'rgba(38,20,24,0.75)', 5, 1.5, -0.6, -0.6);
      fill(g, 'rgba(244,226,204,0.55)', 1, 0.8, 1.05);
      fill(g, '#4b2f49');
      // looking in: the far wall is lit a little, under the near lip it is black
      g.globalCompositeOperation = 'source-atop';
      g.beginPath();
      for (const line of lines) gap(g, line, 1);
      g.clip();
      fill(g, '#14061c', 1, -0.8, -1);
    }),
    light: sheet((g) => {
      blur(g, 'rgba(138,46,240,0.8)', 16, 2.6);
      blur(g, 'rgba(160,70,245,0.75)', 6, 1.2);
      // brightest deep down: the lips of the gap stay dark
      blur(g, '#a94cff', 2.6, 0.75, 0.3, 0.35);
      blur(g, '#c78bff', 1.2, 0.3, 0.4, 0.5);
    }),
    heart: sheet((g) => {
      blur(g, '#d9a4ff', 3, 0.8);
      fill(g, '#f3dcff', 0.55, 0.2, 0.25);
    }),
    ember: sheet((g) => {
      blur(g, 'rgba(138,46,240,0.16)', 14, 2);
      blur(g, 'rgba(126,40,226,0.75)', 2.4, 0.3, 0.6, 0.7);
      blur(g, 'rgba(196,120,255,0.8)', 0.9, 0.1, 0.7, 0.8);
    }),
  };
}

/** The crown: six to a side. Cell of the sheet, angle from upright, length, and how far up the rim it stands. */
const CROWN = [
  { cell: 5, turn: -86, long: 92, x: -58, y: 14 }, { cell: 2, turn: -60, long: 122, x: -50, y: -20 }, { cell: 1, turn: -38, long: 142, x: -34, y: -42 },
  { cell: 0, turn: -20, long: 168, x: -8, y: -50 }, { cell: 3, turn: -4, long: 138, x: 18, y: -46 }, { cell: 4, turn: 12, long: 104, x: 40, y: -34 },
] as const;

const COLORS = ['#b05cf5', '#ebcbff', '#8b8c93', '#5a5358', '#7a2cd6'] as const;

function build(s: CopyStage): ReturnType<SceneModule['build']> {
  const { ctx: c, u } = s;
  const halves = [s.sprite('scene/epic_halfL'), s.sprite('scene/epic_halfR')] as const;
  const cluster = s.sprite('scene/epic_cluster');
  const corner = s.sprite('scene/epic_corner');
  const rays = s.sprite('scene/epic_glow');
  const violet = lightDisc('#a648ff');
  const pale = lightDisc('#ebcbff', '#ffffff', 0.18);
  const bits = createBits(COLORS, s.lean);
  const cuts = CRACKS.map((_, i) => carve(i));
  let before = -1;
  let ended = false;
  let mote = 0;

  /** `lit` is the flash of a blow, `ember` what goes on glowing deep down. */
  function crack(i: number, grown: number, lit: number, ember: number): void {
    const cut = cuts[i]!;
    const lay = (img: Pic, alpha: number): void => put(c, img, cut.x + cut.w / 2, cut.y + cut.h / 2, cut.w, cut.h, alpha);
    const set = cut.stone ? seg(grown, 0.7, 1) : 0;
    if (set < 1) {
      // it runs out from where the blow landed; the painted cut takes over as it arrives
      c.fillStyle = '#1c0a24';
      c.beginPath();
      for (const line of cut.lines) gap(c, line, grown);
      c.fill();
    }
    lay(cut.stone, set);
    // light, not paint: it is added to the stone
    c.globalCompositeOperation = 'lighter';
    lay(cut.light, lit * grown);
    lay(cut.ember, ember);
    lay(cut.heart, lit * grown);
    c.globalCompositeOperation = 'source-over';
  }

  function stone(t: number): void {
    const dark = seg(t, QUIET, QUIET + 0.05);
    let push = 0;
    let dx = 0;
    let dy = 0;
    let lit = 0;
    BLOWS.forEach((at, i) => {
      // out in 50 ms, back with one swing
      const age = t - at;
      if (age < 0) return;
      const b = age < 0.05 ? age / 0.05 : Math.exp(-(age - 0.05) * 13) * Math.cos((age - 0.05) * 26);
      const hit = HIT[i]!;
      push += b * (0.055 + i * 0.02);
      dx += (hit.x / 60) * b * (7 + i * 2);
      dy += (hit.y / 60) * b * (5 + i * 2);
      lit = Math.max(lit, thud(t, at, 0.34));
    });
    lit = (0.5 + 0.5 * lit) * (1 - dark);
    // it lifts off the plate and comes down harder than it rolled in
    const hop = -20 * hump(t, 0, 0.17);
    const land = thud(t, 0.17, 0.14);
    const sx = 1 + push * 0.9 + land * 0.05;
    const sy = 1 + push * 0.45 - land * 0.07;
    dy += hop + land * 4;
    c.globalCompositeOperation = 'lighter';
    BLOWS.forEach((at, i) => {
      const k = thud(t, at, 0.5) * (1 - dark);
      put(c, violet, s.x + HIT[i]!.x * 1.3 * u, s.y + HIT[i]!.y * 1.3 * u, (250 + i * 60) * u * (0.8 + 0.3 * k), undefined, k * 0.85);
    });
    c.globalCompositeOperation = 'source-over';
    s.shell.whole(0.75 * (1 - seg(t, 0.05, 0.35)) + 0.2 * lit, dx * u, dy * u, sx, sy);
    c.save();
    c.translate(s.x + dx * u, s.y + dy * u);
    c.scale(u * sx, u * sy);
    BLOWS.forEach((at, i) => { if (t >= at) crack(i, seg(t, at, at + 0.12), Math.max(thud(t, at, 0.5), lit * 0.8) * (1 - dark), 0.9 * dark); });
    c.restore();
    // the shell bulges over the blow: light swells under its skin
    c.globalCompositeOperation = 'lighter';
    BLOWS.forEach((at, i) => put(c, violet, s.x + (HIT[i]!.x + dx) * u, s.y + (HIT[i]!.y + dy) * u, 150 * u, undefined, thud(t, at, 0.3)));
    c.globalCompositeOperation = 'source-over';
  }

  function crystal(cell: number, x: number, y: number, turn: number, long: number, k: number): void {
    if (!cluster || k <= 0) return;
    const g = easeOutBack(k, 1.5);
    const h = long * u * 1.18 * g;
    const w = h * (0.668 + 0.25 * (1 - k));
    c.save();
    c.translate(x, y);
    c.rotate((turn * Math.PI) / 180);
    c.drawImage(cluster, (cell % 3) * 171, Math.floor(cell / 3) * 256, 170, 256, -w / 2, -h * 0.94, w, h);
    c.restore();
  }

  /** The middle of a half at `t`: thrown out, down onto the plate, rolled over by 8 degrees. */
  function place(side: number, t: number): { x: number; y: number; turn: number; wide: number } {
    const k = seg(t, OPEN, OPEN + 0.42);
    const go = 1 - (1 - k) ** 2;
    const rest = s.ground - 70 * u;
    const knock = Math.abs(Math.sin(Math.min(1, seg(t, OPEN + 0.34, OPEN + 0.56)) * Math.PI)) * 5 * u;
    return {
      x: s.x + side * (40 + 70 * go) * u,
      y: s.y + (rest - s.y) * k * k - Math.sin(k * Math.PI) * 16 * u - knock,
      turn: side * (8 * smooth(k) + 3 * thud(t, OPEN + 0.42, 0.3)) * (Math.PI / 180),
      wide: 0.56 + 0.44 * smooth(seg(t, OPEN, OPEN + 0.26)),
    };
  }

  function broken(t: number, sway: number): void {
    const glow = seg(t, OPEN, OPEN + 0.12);
    const breath = 0.5 - 0.5 * Math.cos((sway / 2.4) * TAU);
    const hx = s.home.x;
    const hy = s.home.y;
    // darkness first, then one light from behind
    c.globalCompositeOperation = 'lighter';
    turned(c, rays, hx, hy, 640 * u * (0.6 + 0.4 * out(glow)), 640 * u * (0.6 + 0.4 * out(glow)), sway * 0.05, glow * (0.8 + 0.12 * breath) + 0.3 * thud(t, OPEN, 0.5));
    if (!s.lean) put(c, violet, hx, hy + 30 * u, 430 * u, 380 * u, glow * (0.42 + 0.14 * breath));
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 6; i++) {
      for (const side of [-1, 1]) {
        const p = place(side, t);
        const q = CROWN[i]!;
        const at = OPEN + 0.05 + (i * 2 + (side > 0 ? 1 : 0)) * 0.04;
        crystal(q.cell, p.x - side * q.x * u * p.wide, p.y + q.y * u, -side * q.turn, q.long * (0.94 + 0.12 * hash(i * 3 + side)), seg(t, at, at + 0.26));
      }
    }
    for (const side of [-1, 1]) {
      const p = place(side, t);
      const img = halves[side < 0 ? 0 : 1];
      if (img) turned(c, img, p.x, p.y, 196 * u * p.wide, 196 * u, p.turn);
      else for (let i = 0; i < s.shell.pieces.length; i++) if ((s.shell.pieces[i]!.x < 0) === side < 0) s.shell.piece(i, side * 70 * u * seg(t, OPEN, OPEN + 0.34), 34 * u * seg(t, OPEN, OPEN + 0.34), side * 0.14);
    }
    // the druse keeps a slow light of its own
    c.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const p = place(side, t);
      put(c, violet, p.x - side * 12 * u, p.y, 130 * u * p.wide, 160 * u, 0.3 * breath + 0.7 * thud(t, OPEN, 0.6));
    }
    c.globalCompositeOperation = 'source-over';
  }

  function corners(t: number): void {
    if (!corner) return;
    for (let i = 0; i < 4; i++) {
      const k = seg(t, 1.8 + i * 0.05, 2.2 + i * 0.05);
      if (k <= 0) continue;
      const size = (i < 2 ? 104 : 124) * u;
      // the lower two sink away again: the buttons come there
      const gone = i < 2 ? 0 : smooth(seg(t, END - 0.28, END));
      if (gone >= 1) continue;
      const off = (1 - easeOutBack(k, 1.2) + gone * 1.5) * size * 0.7;
      c.save();
      c.translate(i % 2 ? s.w : 0, i < 2 ? 0 : s.h);
      c.scale(i % 2 ? -1 : 1, i < 2 ? 1 : -1);
      c.drawImage(corner, -off - 2, -off - 2, size, size);
      c.restore();
    }
  }

  /** Everything at one moment, without particles. `sway` is the clock of what never stops. */
  function picture(t: number, sway: number, copy = -1): void {
    const lights = 0.4 * smooth(seg(t, 0, 0.25)) + 0.46 * seg(t, QUIET, QUIET + 0.06) - 0.36 * smooth(seg(t, OPEN, OPEN + 0.3));
    s.dim(lights);
    const near = 0.05 * out(seg(t, 0.9, 1.0)) + 0.05 * out(seg(t, 1.2, 1.3)) - 0.1 * smooth(seg(t, OPEN, OPEN + 0.45));
    const shake = s.reduced ? 0 : 5 * Math.cos((t - 0.17) * 60) * thud(t, 0.17, 0.28)
      + BLOWS.reduce((n, at, i) => n + (2 + i) * Math.cos((t - at) * 55) * thud(t, at, 0.2), 0) + 5 * Math.cos((t - OPEN) * 45) * thud(t, OPEN, 0.3);
    s.camera(shake * u, 1 + near);
    if (t < OPEN) return stone(t);
    broken(t, sway);
    s.plinth(smooth(seg(t, OPEN + 0.12, RISE + 0.1)));
    corners(t);
    const { x, y, size } = s.home;
    if (copy >= 0) {
      // the one already owned stands there; the new one sinks into it
      s.skin.draw(x, y, size * smooth(seg(t, OPEN, OPEN + 0.2)), sway);
      const k = seg(copy, 0.62, 1.05);
      if (k > 0 && k < 1) {
        c.save();
        c.globalAlpha = Math.min(1, k * 5) * (1 - seg(k, 0.8, 1));
        s.skin.draw(x, y - 190 * u * (1 - k * k), size * (0.72 + 0.28 * k), sway);
        c.restore();
      }
      const flare = thud(copy, 1.03, 0.45);
      c.globalCompositeOperation = 'lighter';
      put(c, pale, x, y, size * (1 + 0.5 * (1 - flare)), undefined, flare * 0.75);
      c.globalCompositeOperation = 'source-over';
      // gone when the words come with their own row of stars
      starBar(s, smooth(seg(copy, 1.03, 1.3)), seg(copy, 0.6, 0.8) * (1 - seg(copy, SHORT - 0.22, SHORT)), '#b05cf5');
      return;
    }
    const k = seg(t, RISE, RISE + 0.42);
    if (k <= 0) return;
    c.globalCompositeOperation = 'lighter';
    put(c, pale, x, y + 70 * u * (1 - out(k)), size * 1.25, undefined, hump(t, RISE - 0.05, RISE + 0.5) * 0.7);
    c.globalCompositeOperation = 'source-over';
    s.skin.draw(x, y + 96 * u * (1 - easeOutBack(k, 1.3)), size * (0.45 + 0.55 * out(k)), sway);
  }

  const stills = s.reduced ? createStills(s, (t) => picture(t, 0), [[0, 1.45], [0.9, 2.09], [1.8, 3.6]]) : null;

  /** What happens once, at its moment. */
  function beats(t: number): void {
    const hits = (at: number): boolean => before < at && t >= at;
    const spray = (n: number, x: number, y: number, fast: number, seed: number): void => {
      for (let i = 0; i < n; i++) {
        const a = hash(seed + i) * TAU;
        const v = fast * (0.4 + 0.6 * hash(seed + i * 7)) * u;
        const shard = i % 3 === 0;
        bits.add(shard ? DOT : CHIP, x, y, Math.cos(a) * v, Math.sin(a) * v - 70 * u, 0.5 + 0.4 * hash(i + seed * 3), (shard ? 4 : 5) * u, shard ? i % 2 : 2 + (i % 2), 900 * u, 0.6, s.ground + 14 * u);
      }
    };
    if (hits(0)) s.sound('skinEpic');
    if (hits(0.17)) {
      s.buzz(16);
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1;
        bits.add(PUFF, s.x + side * (40 + 40 * hash(i)) * u, s.ground - 2 * u, side * (60 + 90 * hash(i + 4)) * u, -(10 + 30 * hash(i + 9)) * u, 0.7, 20 * u, 2, 0, 2.4);
      }
    }
    BLOWS.forEach((at, i) => {
      if (!hits(at)) return;
      s.buzz(18 + i * 8);
      spray(8 + i * 5, s.x + HIT[i]!.x * u, s.y + HIT[i]!.y * u, 260 + i * 60, i * 31 + 2);
    });
    if (hits(OPEN)) {
      s.buzz([30, 30, 50]);
      spray(s.lean ? 20 : 44, s.x, s.y, 520, 77);
    }
    // motes that never stop
    if (t > OPEN + 0.3) {
      while (mote < t) {
        mote = Math.max(mote, t - 0.2) + 0.16;
        const n = Math.round(mote * 50);
        bits.add(DOT, s.home.x + (hash(n) - 0.5) * 300 * u, s.ground - hash(n + 1) * 60 * u, (hash(n + 2) - 0.5) * 16 * u, -(26 + 30 * hash(n + 3)) * u, 2.6, (2 + 2.4 * hash(n + 4)) * u, n % 2);
      }
    }
  }

  return {
    frame(clock, dt) {
      if (stills) {
        if (before < 0) s.sound('skinEpic');
        before = clock;
        stills(clock);
        return;
      }
      // the short form keeps one blow, the breath and the break
      const copy = s.short ? (ended ? Math.max(clock, SHORT) : clock) : -1;
      const t = !s.short ? (ended ? Math.max(clock, END) : clock)
        : copy < 0.28 ? 1.2 + copy : copy < 0.36 ? QUIET + (copy - 0.28) * 2.5 : OPEN + (copy - 0.36) * 1.3;
      picture(t, clock, copy);
      if (before < 0 && s.short) { s.sound('skinEpic'); before = 1.19; }
      beats(t);
      before = t;
      bits.step(dt);
      c.globalCompositeOperation = t > OPEN + 0.9 ? 'lighter' : 'source-over';
      bits.draw(c, false);
      c.globalCompositeOperation = 'source-over';
    },
    finish() {
      ended = true;
      before = Math.max(before, 90);
      bits.clear();
      mote = 0;
    },
    dispose() {
      bits.clear();
    },
  };
}

const epic: SceneModule = {
  rarity: 'EPIC',
  seconds: END,
  shortSeconds: SHORT,
  skinAt: RISE,
  assets: ['scene/epic_halfL', 'scene/epic_halfR', 'scene/epic_cluster', 'scene/epic_corner', 'scene/epic_glow'],
  build,
};
export default epic;
