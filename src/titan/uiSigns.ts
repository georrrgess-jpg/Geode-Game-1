/**
 * The signs of a duel, the same on every Titan and told apart by shape before colour: a white ring that
 * closes is a tap, a striped red band on the floor is a swipe, a blue bar round the thumb is a hold, a gold
 * crystal is there to be struck. All in screen pixels. What is not a plain line is painted once, ahead.
 */
import { ARC, GREEN, GREEN_PERFECT, LET_GO_GOOD } from './verbs';
import type { MoveView } from './duel';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const LINE = '#2A130C';
export const DANGER = '#FF4A3D';
export const BLUE = '#2F86F0';
export const GOLD = '#FFD23F';
/** The band on the floor. */
export const BAND_H = 96;
/** The pictures of lit ground: taller than the band, for their rims fade out. */
const GROUND_W = 300;
const GROUND_H = 132;
/** How large a gold crystal is, and the last one of an opening. */
export const CORE = 64;
export const CORE_BIG = 82;
/** The ring closes from here to 1. */
const RING_FROM = 2.2;
/** From the middle of a blow's sign to its outermost edge at this moment, for a ring that ends at `r`. */
export const ringReach = (r: number, p: number): number => r * (RING_FROM - (RING_FROM - 1) * p) + 6;
const DASH: number[] = [7, 9];
const SOLID: number[] = [];

const paint = (w: number, h: number, draw: (g: Ctx) => void, k = 2): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * k);
  c.height = Math.ceil(h * k);
  const g = c.getContext('2d');
  if (g) {
    g.scale(k, k);
    draw(g);
  }
  return c;
};

/** A cut crystal with a white edge. `size` is its height. */
function crystal(size: number, light: string, main: string, deep: string): HTMLCanvasElement {
  return paint(size + 16, size + 16, (g) => {
    g.translate(size / 2 + 8, size / 2 + 8);
    const r = size / 2;
    const rim = [[0, -1], [0.72, -0.48], [0.72, 0.36], [0, 1], [-0.72, 0.36], [-0.72, -0.48]] as const;
    const face = (ink: string, pts: readonly (readonly [number, number])[]): void => {
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(x * r, y * r);
      g.closePath();
      g.fillStyle = ink;
      g.fill();
    };
    g.lineJoin = 'round';
    g.beginPath();
    for (const [x, y] of rim) g.lineTo(x * r, y * r);
    g.closePath();
    g.strokeStyle = LINE;
    g.lineWidth = 11;
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.stroke();
    face(main, rim);
    const table = [[0, -0.5], [0.38, -0.22], [0.38, 0.2], [0, 0.52], [-0.38, 0.2], [-0.38, -0.22]] as const;
    face('rgba(255,255,255,0.62)', [rim[0], rim[5], table[5], table[0]]);
    face('rgba(255,255,255,0.3)', [rim[0], rim[1], table[1], table[0]]);
    face('rgba(255,255,255,0.18)', [rim[5], rim[4], table[4], table[5]]);
    face(deep, [rim[1], rim[2], table[2], table[1]]);
    face(deep, [rim[2], rim[3], table[3], table[2]]);
    face(light, table);
    face('rgba(255,255,255,0.75)', [table[5], table[0], [-0.05, -0.12], [-0.3, 0.02]]);
  });
}

/** A round soft light, for `lighter`. */
export function softLight(color: string, size = 128): HTMLCanvasElement {
  return paint(size, size, (g) => {
    const r = size / 2;
    const fade = g.createRadialGradient(r, r, 0, r, r, r);
    fade.addColorStop(0, color);
    fade.addColorStop(0.35, `${color}aa`);
    fade.addColorStop(0.7, `${color}2b`);
    fade.addColorStop(1, `${color}00`);
    g.fillStyle = fade;
    g.fillRect(0, 0, size, size);
  }, 1);
}

/** Danger, painted on the floor as one looks along it: the ground bursts open round the place where it will be hit. */
function hotGround(): HTMLCanvasElement {
  return paint(GROUND_W, GROUND_H, (g) => {
    const mx = GROUND_W / 2;
    // everything is drawn as seen from above, then laid flat
    g.translate(mx, GROUND_H / 2);
    g.scale(1, GROUND_H / GROUND_W);
    const heat = g.createRadialGradient(0, 0, 0, 0, 0, mx);
    heat.addColorStop(0, 'rgba(255,190,80,0.95)');
    heat.addColorStop(0.2, 'rgba(255,104,28,0.95)');
    heat.addColorStop(0.5, 'rgba(232,38,14,0.88)');
    heat.addColorStop(0.76, 'rgba(188,16,8,0.62)');
    heat.addColorStop(1, 'rgba(120,0,0,0)');
    g.fillStyle = heat;
    g.fillRect(-mx, -mx, GROUND_W, GROUND_W);
    g.lineJoin = 'miter';
    // long cracks to the rim, each with a branch; a dark lip round a bright cleft
    const crack = (ink: string, thick: number): void => {
      g.fillStyle = ink;
      const cleft = (x: number, y: number, a: number, long: number, wide: number, seed: number): void => {
        const pts: Array<readonly [number, number, number]> = [];
        for (let s = 0; s <= 6; s++) {
          const k = s / 6;
          const bend = s && s < 6 ? (((seed * 13 + s * 29) % 11) / 11 - 0.5) * long * 0.17 : 0;
          pts.push([x + Math.cos(a) * long * k - Math.sin(a) * bend, y + Math.sin(a) * long * k + Math.cos(a) * bend, wide * (1 - k) ** 0.7]);
        }
        g.beginPath();
        for (const [px, py, w] of pts) g.lineTo(px - Math.sin(a) * w, py + Math.cos(a) * w);
        for (const [px, py, w] of pts.reverse()) g.lineTo(px + Math.sin(a) * w, py - Math.cos(a) * w);
        g.fill();
      };
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + ((i * 7) % 5) * 0.07;
        const long = mx * (0.66 + ((i * 11) % 7) * 0.035);
        cleft(0, 0, a, long, thick * 2.3, i);
        const at = long * 0.45;
        cleft(Math.cos(a) * at, Math.sin(a) * at, a + (i % 2 ? 0.75 : -0.75), long * 0.4, thick * 1.25, i + 4);
      }
    };
    crack('rgba(52,8,4,0.9)', 3.6);
    crack('#FFD65E', 1.7);
  });
}

/** The way out: ground in a warm light. */
function safeGround(): HTMLCanvasElement {
  return paint(GROUND_W, GROUND_H, (g) => {
    const mx = GROUND_W / 2;
    g.translate(mx, GROUND_H / 2);
    g.scale(1, GROUND_H / GROUND_W);
    const warm = g.createRadialGradient(0, 0, 0, 0, 0, mx);
    warm.addColorStop(0, 'rgba(255,226,140,0.8)');
    warm.addColorStop(0.5, 'rgba(255,190,70,0.5)');
    warm.addColorStop(1, 'rgba(255,160,40,0)');
    g.fillStyle = warm;
    g.fillRect(-mx, -mx, GROUND_W, GROUND_W);
  });
}

/** A chevron pointing right, 44 px high. */
const chevron = (): HTMLCanvasElement => paint(40, 56, (g) => {
  g.lineJoin = g.lineCap = 'round';
  for (const [ink, width] of [[LINE, 17], ['#ffffff', 11]] as const) {
    g.strokeStyle = ink;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(11, 11); g.lineTo(28, 28); g.lineTo(11, 45);
    g.stroke();
  }
});

/** The needle of the bench: a brass pointer with a ruby, its tip up at the middle of the top edge. */
const needle = (): HTMLCanvasElement => paint(34, 70, (g) => {
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(17, 3); g.lineTo(26, 40); g.lineTo(17, 66); g.lineTo(8, 40);
  g.closePath();
  g.lineWidth = 6;
  g.strokeStyle = LINE;
  g.stroke();
  g.fillStyle = '#FFC53F';
  g.fill();
  g.beginPath();
  g.moveTo(17, 3); g.lineTo(17, 66); g.lineTo(8, 40);
  g.closePath();
  g.fillStyle = '#FFF0B4';
  g.fill();
  g.beginPath();
  g.arc(17, 41, 5, 0, TAU);
  g.fillStyle = '#E5324A';
  g.fill();
  g.lineWidth = 1.5;
  g.stroke();
});

export interface Signs {
  /** `r` is the size it closes to. */
  ring(c: Ctx, x: number, y: number, r: number, m: MoveView): void;
  /** `mid` is the middle of the floor; the screen reaches from 0 to `w`. */
  floor(c: Ctx, m: MoveView, mid: number, w: number, y: number, t: number): void;
  /** One half (or both) for a moment: what he shows before a string. */
  tell(c: Ctx, side: string, mid: number, w: number, y: number): void;
  hold(c: Ctx, m: MoveView, x: number, y: number, t: number): void;
  core(c: Ctx, x: number, y: number, age: number, left: number, big: boolean, need: number, t: number): void;
  /** Three seals side by side. */
  seals(c: Ctx, m: MoveView, at: (i: number) => { x: number; y: number }, t: number): void;
  dial(c: Ctx, x: number, y: number, r: number, degrees: number, t: number): void;
  /** Under the heart at (x, y), radius r. */
  arc(c: Ctx, x: number, y: number, r: number, at: number | null, green: number, held: boolean, t: number): void;
}

/** The Sphinx's lit eyes and seals, left, middle, right: LIT in art/titan_sandstone.py, as light as they come out there. */
export const SEAL_HUES = ['#3CF27A', '#38CDFF', '#FF86E0'] as const;

export function createSigns(): Signs {
  const gold = crystal(CORE, '#FFE98C', GOLD, 'rgba(176,96,0,0.5)');
  const big = crystal(CORE_BIG, '#FFF3B0', '#FFC21F', 'rgba(176,80,0,0.55)');
  const seal = SEAL_HUES.map((hue) => crystal(66, '#ffffff', hue, 'rgba(30,10,40,0.4)'));
  const sealOff = crystal(66, '#a79a8e', '#77695e', 'rgba(30,10,10,0.5)');
  const shine = softLight('#FFE27A', 160);
  const white = softLight('#FFFFFF', 160);
  const danger = hotGround();
  const safe = safeGround();
  const arrow = chevron();
  const pointer = needle();

  const circle = (c: Ctx, x: number, y: number, r: number, width: number, ink: string): void => {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.lineWidth = width;
    c.strokeStyle = ink;
    c.stroke();
  };
  /** Lit ground from `from` to `to`; its rim fades a little beyond both. */
  const ground = (c: Ctx, pic: HTMLCanvasElement, from: number, to: number, y: number, grow = 1): void => {
    const w = (to - from) * 1.34 * grow;
    const h = GROUND_H * grow;
    c.drawImage(pic, (from + to) / 2 - w / 2, y - h / 2, w, h);
  };
  const arrows = (c: Ctx, x: number, y: number, turn: number, t: number): void => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    for (let i = 0; i < 3; i++) {
      const k = (t * 1.8 + 1 - i / 3) % 1;
      c.globalAlpha = 0.45 + 0.55 * k;
      c.drawImage(arrow, -62 + i * 36, -30, 43, 60);
    }
    c.restore();
  };

  return {
    ring(c, x, y, r, m) {
      const { move, left, p, real } = m;
      const size = r * (RING_FROM - (RING_FROM - 1) * p);
      const now = real && left <= 0.075;
      c.globalAlpha = Math.min(1, p * 7);
      // where it ends: the fixed half of the sign
      circle(c, x, y, r, real ? 5 : 3, 'rgba(42,19,12,0.75)');
      circle(c, x, y, r, real ? 2.5 : 1.5, now ? GOLD : 'rgba(255,255,255,0.9)');
      if (!real) c.setLineDash(DASH);
      const width = real ? 6 : 3.5;
      circle(c, x, y, size, width + 5, 'rgba(42,19,12,0.9)');
      circle(c, x, y, size, width, now ? GOLD : '#ffffff');
      if (!real) c.setLineDash(SOLID);
      if (now) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.75;
        c.drawImage(shine, x - r * 2, y - r * 2, r * 4, r * 4);
        c.globalCompositeOperation = 'source-over';
      }
      if (move.rally && move.rally[1] > 1) {
        // a rally shows how many throws are still to come
        c.globalAlpha = 1;
        for (let i = 0; i < move.rally[1]; i++) {
          c.beginPath();
          c.arc(x + (i - (move.rally[1] - 1) / 2) * 13, y + r + 15, 4.5, 0, TAU);
          c.fillStyle = i <= move.rally[0] ? '#ffffff' : 'rgba(42,19,12,0.75)';
          c.fill();
          c.lineWidth = 1.5;
          c.strokeStyle = LINE;
          c.stroke();
        }
      }
      c.globalAlpha = 1;
    },

    floor(c, m, mid, w, y, t) {
      const { side, blocked, hidden } = m.move;
      if (hidden) return;
      const show = Math.min(1, m.p * 8);
      const from = side === 'right' ? mid : 0;
      const to = side === 'left' ? mid : w;
      if (!m.answered && side && !blocked) {
        // the other half waits in a warm light
        c.globalAlpha = show * 0.85;
        ground(c, safe, side === 'left' ? mid : 0, side === 'left' ? w : mid, y);
      }
      // it swells and grows hotter the nearer the blow
      const beat = Math.abs(Math.sin(t * 9));
      const last = m.left < 0.4;
      c.globalAlpha = show * (last ? 1 : 0.72 + 0.2 * beat);
      ground(c, danger, from, to, y, 0.94 + 0.08 * m.p + (last ? 0.03 * beat : 0));
      if (m.answered) { c.globalAlpha = 1; return; }
      c.globalAlpha = show;
      if (blocked) arrows(c, mid, y - 78, -Math.PI / 2, t);
      else if (side) arrows(c, side === 'left' ? mid + (w - mid) / 2 : mid / 2, y, side === 'left' ? 0 : Math.PI, t);
      else {
        arrows(c, w * 0.2, y, Math.PI, t);
        arrows(c, w * 0.8, y, 0, t);
      }
      c.globalAlpha = 1;
    },

    tell(c, side, mid, w, y) {
      if (side !== '<' && side !== '>') return;
      c.globalAlpha = 0.85;
      ground(c, danger, side === '<' ? 0 : mid, side === '<' ? mid : w, y);
      c.globalAlpha = 1;
    },

    hold(c, m, x, y, t) {
      const r = 60;
      const from = Math.PI * 1.17;
      const span = Math.PI * 0.66;
      const beam = m.move.beam ?? 1.2;
      const notch = 1 - LET_GO_GOOD / beam;
      c.globalAlpha = Math.min(1, m.p * 7);
      c.lineCap = 'round';
      const sweep = (a: number, b: number, width: number, ink: string): void => {
        c.beginPath();
        c.arc(x, y, r, from + span * a, from + span * b);
        c.lineWidth = width;
        c.strokeStyle = ink;
        c.stroke();
      };
      sweep(0, 1, 30, LINE);
      sweep(0, 1, 24, '#ffffff');
      sweep(0, 1, 18, '#123A78');
      sweep(notch, 1, 18, GOLD);
      if (m.beam > 0) sweep(0, Math.max(0.02, m.beam), 12, m.beam > notch ? '#ffffff' : BLUE);
      c.lineCap = 'butt';
      // the thumb's place: it calls until the thumb is there
      const call = m.held ? 0.9 : 0.86 + 0.14 * Math.sin(t * 12);
      circle(c, x, y, 30 * call, 9, LINE);
      circle(c, x, y, 30 * call, 5, m.held ? BLUE : '#ffffff');
      if (!m.held && m.left > 0) {
        const grow = 1 + (1 - m.p) * 0.9;
        circle(c, x, y, 30 * grow, 3, BLUE);
      }
      if (m.beam > notch) {
        c.globalCompositeOperation = 'lighter';
        c.drawImage(shine, x - 110, y - 110, 220, 220);
        c.globalCompositeOperation = 'source-over';
      }
      c.globalAlpha = 1;
    },

    core(c, x, y, age, left, last, need, t) {
      const size = last ? CORE_BIG : CORE;
      const come = Math.min(1, age / 0.12);
      const go = Math.min(1, Math.max(0, left) / 0.18);
      const k = (0.4 + 0.6 * come) * (1 + 0.07 * Math.sin(t * 11 + x)) * (0.6 + 0.4 * go);
      const s = (size + 16) * k;
      c.globalAlpha = come * go;
      c.globalCompositeOperation = 'lighter';
      const halo = size * (last ? 2.7 : 2.1) * k;
      c.drawImage(shine, x - halo / 2, y - halo / 2, halo, halo);
      c.globalCompositeOperation = 'source-over';
      c.drawImage(last ? big : gold, x - s / 2, y - s / 2, s, s);
      for (let i = 0; need > 1 && i < need; i++) {
        c.beginPath();
        c.arc(x + (i - (need - 1) / 2) * 13, y + size / 2 + 13, 5, 0, TAU);
        c.fillStyle = GOLD;
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = LINE;
        c.stroke();
      }
      c.globalAlpha = 1;
    },

    seals(c, m, at, t) {
      const { move, blink, answer, tapped } = m;
      const taps = move.order!.length - (move.lie === undefined ? 0 : 1);
      for (let i = 0; i < 3; i++) {
        const { x, y } = at(i);
        const lit = blink >= 0 && move.order![blink] === i;
        const lie = lit && blink === move.lie;
        const k = lit ? 1.16 : answer ? 1 + 0.03 * Math.sin(t * 9 + i) : 0.9;
        if (lit && !lie) {
          c.globalCompositeOperation = 'lighter';
          c.drawImage(white, x - 80, y - 80, 160, 160);
          c.globalCompositeOperation = 'source-over';
        }
        const s = 82 * k;
        c.globalAlpha = lit || answer ? 1 : 0.75;
        c.drawImage(lie ? sealOff : seal[i]!, x - s / 2, y - s / 2, s, s);
        c.globalAlpha = 1;
        if (!lie) continue;
        // a wink: one closed lid across the stone
        c.beginPath();
        c.arc(x, y - 6, 17, 0.35, Math.PI - 0.35);
        c.lineCap = 'round';
        c.lineWidth = 9;
        c.strokeStyle = LINE;
        c.stroke();
        c.lineWidth = 5;
        c.strokeStyle = '#ffffff';
        c.stroke();
        c.lineCap = 'butt';
      }
      if (!answer) return;
      const { x, y } = at(1);
      for (let i = 0; i < taps; i++) {
        c.beginPath();
        c.arc(x + (i - (taps - 1) / 2) * 16, y + 56, 5.5, 0, TAU);
        c.fillStyle = i < tapped ? GOLD : '#ffffff';
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = LINE;
        c.stroke();
      }
    },

    dial(c, x, y, r, degrees, t) {
      const up = Math.min(degrees, 360 - degrees) < 40;
      circle(c, x, y, r, 26, LINE);
      circle(c, x, y, r, 20, '#A8620C');
      circle(c, x, y, r + 3, 12, '#FFC53F');
      // the gate at the top, and the notch that comes round to it
      c.lineCap = 'round';
      for (const [width, ink] of [[22, LINE], [14, up ? '#ffffff' : '#22B866']] as const) {
        c.beginPath();
        c.arc(x, y, r, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42);
        c.lineWidth = width;
        c.strokeStyle = ink;
        c.stroke();
      }
      c.lineCap = 'butt';
      const a = (degrees - 90) * (Math.PI / 180);
      const s = 46 * (up ? 1.2 : 1);
      c.drawImage(gold, x + Math.cos(a) * r - s / 2, y + Math.sin(a) * r - s / 2, s, s);
      if (!up) return;
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.6 + 0.2 * Math.sin(t * 30);
      c.drawImage(shine, x - 70, y - r - 70, 140, 140);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    },

    arc(c, x, y, r, at, green, held, t) {
      // it hangs under the heart like a smile, left to right
      const start = Math.PI / 2 + ((ARC / 2) * Math.PI) / 180;
      const to = (deg: number): number => start - (deg * Math.PI) / 180;
      const sweep = (a: number, b: number, width: number, ink: string): void => {
        c.beginPath();
        c.arc(x, y, r, to(a), to(b), true);
        c.lineWidth = width;
        c.strokeStyle = ink;
        c.stroke();
      };
      c.lineCap = 'round';
      sweep(0, ARC, 34, LINE);
      sweep(0, ARC, 28, '#FFC53F');
      sweep(0, ARC, 20, '#5C2F17');
      c.lineCap = 'butt';
      sweep(green - GREEN / 2, green + GREEN / 2, 20, '#22B866');
      sweep(green - GREEN_PERFECT / 2, green + GREEN_PERFECT / 2, 20, '#C9FFDD');
      if (at === null) return;
      const a = to(at);
      const near = Math.abs(at - green) <= GREEN / 2;
      if (held && near) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.8 + 0.2 * Math.sin(t * 40);
        c.drawImage(shine, x + Math.cos(a) * r - 60, y + Math.sin(a) * r - 60, 120, 120);
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
      }
      c.save();
      c.translate(x + Math.cos(a) * (r + 30), y + Math.sin(a) * (r + 30));
      c.rotate(a - Math.PI / 2);
      c.drawImage(pointer, -19, -44, 38, 78);
      c.restore();
    },
  };
}
