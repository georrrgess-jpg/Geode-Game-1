/**
 * What shows on a hammer of any shape: the special hammer's element (a charm on the haft, lights round
 * the head, a trail and a burst of its own) and the force of Power (one more glowing band, and a bigger
 * flash, every ten levels). Every picture is painted once, while the bench is idle; a frame only copies.
 */
import type { HammerId, HammerVisual } from '../shared/types';
import { wornSkin } from '../vault/skinArt';
import { clamp, easeOutBack, easeOutCubic, hash, poly, roundRect, TAU, type Ctx } from './fxMath';
import { addLayer } from './layers';

/** The parts of a pose this file reads (hammerRenderer.ts, HammerPose). */
interface Held {
  x: number;
  y: number;
  angle: number;
  length: number;
  ghost?: boolean;
  alpha?: number;
  /** 0..1 star on the head at the top of the wind-up. */
  gleam?: number;
}

type Pic = HTMLCanvasElement;
type Motion = 'pull' | 'shield' | 'rise' | 'glint' | 'float' | 'orbit' | 'spin' | 'coals' | 'fall';

interface Element {
  deep: string;
  main: string;
  light: string;
  motion: Motion;
  /** White sign on the charm, in a box of 20 x 20 about the middle. */
  sign(g: Ctx): void;
  /** One loose piece of the element, in a box of 32 x 32 about the middle. */
  mote(g: Ctx): void;
}

const INK = '#2A1A3E';
const HY = -80;

const dot = (g: Ctx, x: number, y: number, r: number, color: string): void => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};

function line(g: Ctx, pts: readonly number[], width: number, color: string, close = false): void {
  g.beginPath();
  g.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  if (close) g.closePath();
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}

function fill(g: Ctx, pts: readonly number[], color: string): void {
  g.fillStyle = color;
  g.beginPath();
  poly(g, pts);
  g.fill();
}

function soft(g: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(0.45, `${color}88`);
  grad.addColorStop(1, `${color}00`);
  const base = g.globalAlpha;
  g.globalAlpha = base * alpha;
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = base;
}

const star = (g: Ctx, r: number, color: string, points = 5, inner = 0.46, rot = -Math.PI / 2): void => {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = rot + (i * Math.PI) / points;
    const k = i % 2 ? r * inner : r;
    if (i) g.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    else g.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  g.closePath();
  g.fill();
};

const flame = (g: Ctx, s: number, color: string): void => {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, -s);
  g.bezierCurveTo(s * 0.2, -s * 0.4, s * 0.85, -s * 0.15, s * 0.62, s * 0.42);
  g.bezierCurveTo(s * 0.42, s * 0.95, -s * 0.42, s * 0.95, -s * 0.62, s * 0.42);
  g.bezierCurveTo(-s * 0.8, 0, -s * 0.3, -s * 0.1, 0, -s);
  g.fill();
};

const clover = (g: Ctx, s: number, color: string): void => {
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * TAU) / 4;
    dot(g, Math.cos(a) * s * 0.52, Math.sin(a) * s * 0.52, s * 0.46, color);
  }
  line(g, [0, 0, s * 0.18, s * 1.02], s * 0.2, color);
};

const spiral = (g: Ctx, s: number, width: number, color: string, turns = 1.7): void => {
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const a = u * turns * TAU;
    const x = Math.cos(a) * s * u;
    const y = Math.sin(a) * s * u;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.lineCap = 'round';
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
};

const shieldPath = (g: Ctx, s: number): void => {
  g.beginPath();
  g.moveTo(0, -s);
  g.quadraticCurveTo(s * 0.5, -s * 0.62, s * 0.88, -s * 0.66);
  g.quadraticCurveTo(s * 0.95, s * 0.35, 0, s);
  g.quadraticCurveTo(-s * 0.95, s * 0.35, -s * 0.88, -s * 0.66);
  g.quadraticCurveTo(-s * 0.5, -s * 0.62, 0, -s);
};

const boltPts = (s: number): number[] => [s * 0.25, -s, -s * 0.62, s * 0.15, -s * 0.05, s * 0.15, -s * 0.25, s, s * 0.62, -s * 0.2, s * 0.05, -s * 0.2];

const RAINBOW = ['#FF5A6E', '#FFB83C', '#6EF082', '#50C8FF', '#B982FF'];

export const ELEMENTS: Record<HammerId, Element> = {
  magnet: {
    deep: '#1546C8', main: '#2F8BFF', light: '#A8EBFF', motion: 'pull',
    sign(g) {
      // a horseshoe magnet
      g.beginPath();
      g.arc(0, 1, 5.6, 0, Math.PI);
      g.lineWidth = 4.4;
      g.lineCap = 'butt';
      g.strokeStyle = '#FFFFFF';
      g.stroke();
      g.fillStyle = '#FFFFFF';
      g.fillRect(-7.8, -3.4, 4.4, 4.8);
      g.fillRect(3.4, -3.4, 4.4, 4.8);
      g.fillStyle = '#FF5A6E';
      g.fillRect(-7.8, -8, 4.4, 4.2);
      g.fillRect(3.4, -8, 4.4, 4.2);
    },
    mote(g) {
      soft(g, 0, 0, 15, '#4FB8FF', 0.9);
      fill(g, boltPts(10), '#8FE0FF');
      fill(g, boltPts(6.4), '#FFFFFF');
    },
  },
  guard: {
    deep: '#067A56', main: '#18C98A', light: '#C4FFE4', motion: 'shield',
    sign(g) {
      shieldPath(g, 9);
      g.fillStyle = '#FFFFFF';
      g.fill();
      line(g, [-3.6, 0, -0.9, 3, 4, -3], 2.4, '#0A9A6C');
    },
    mote(g) {
      soft(g, 0, 0, 15, '#4CFFB0', 0.7);
      shieldPath(g, 9);
      g.fillStyle = '#7CFFC8';
      g.fill();
      shieldPath(g, 5.4);
      g.fillStyle = '#F2FFF8';
      g.fill();
    },
  },
  fever: {
    deep: '#B83A00', main: '#FF8A14', light: '#FFE27A', motion: 'rise',
    sign(g) {
      flame(g, 9, '#FFFFFF');
      g.translate(0, 3);
      flame(g, 4.6, '#FF9A1F');
      g.translate(0, -3);
    },
    mote(g) {
      soft(g, 0, 0, 15, '#FF7A10', 0.8);
      flame(g, 10, '#FF8A14');
      g.translate(0, 2.4);
      flame(g, 6, '#FFE27A');
      g.translate(0, -2.4);
    },
  },
  prism: {
    deep: '#A8186E', main: '#F2479E', light: '#FFD6EE', motion: 'glint',
    sign(g) {
      fill(g, [0, -8.6, 8.8, 6.6, -8.8, 6.6], '#FFFFFF');
      RAINBOW.forEach((c, i) => line(g, [0, 0.5, 6.4 - i * 0.2, 6 - i * 2.6], 1.5, c));
    },
    mote(g) {
      soft(g, 0, 0, 14, '#FFB0E4', 0.6);
      fill(g, [0, -12, 6, 0, 0, 12, -6, 0], '#FF7AC8');
      fill(g, [0, -12, 6, 0, 0, 0], '#8FE0FF');
      fill(g, [0, 12, 6, 0, 0, 0], '#FFE27A');
      fill(g, [0, -12, -6, 0, 0, -1], '#FFFFFF');
    },
  },
  lucky: {
    deep: '#4A1FA8', main: '#7E4DF0', light: '#C8FFB8', motion: 'float',
    sign(g) {
      clover(g, 8.6, '#FFFFFF');
      dot(g, 0, 0, 1.7, '#5CD07A');
    },
    mote(g) {
      soft(g, 0, 0, 15, '#5CF09A', 0.7);
      clover(g, 10, '#1FA85A');
      clover(g, 8, '#6CF59A');
      dot(g, -3, -3, 1.6, '#F2FFF0');
    },
  },
  cosmic: {
    deep: '#2A2AB0', main: '#4F6BFF', light: '#BFF4FF', motion: 'orbit',
    sign(g) {
      star(g, 9.2, '#FFFFFF');
    },
    mote(g) {
      soft(g, 0, 0, 15, '#6FD8FF', 0.95);
      star(g, 11, '#FFD452');
      star(g, 6.6, '#FFFBE0');
    },
  },
  drill: {
    deep: '#A84A00', main: '#FF9A1A', light: '#FFE6A0', motion: 'spin',
    sign(g) {
      spiral(g, 9, 2.8, '#FFFFFF');
    },
    mote(g) {
      soft(g, 0, 0, 14, '#FFA52E', 0.8);
      fill(g, [-9, -3, 9, 0, -9, 3], '#FFD468');
      fill(g, [-7, -1.4, 7, 0, -7, 1.4], '#FFFFFF');
    },
  },
  ember: {
    deep: '#7A0A1E', main: '#E8371A', light: '#FFC24A', motion: 'coals',
    sign(g) {
      fill(g, [-8, 3, -6, -5, 0, -8, 6.6, -4, 8, 3.4, 2, 7.6, -4.6, 7], '#FFFFFF');
      line(g, [-5, -1, -1, 1, 0, 5], 1.8, '#E8371A');
      line(g, [-1, 1, 4.6, -2.4], 1.8, '#E8371A');
    },
    mote(g) {
      soft(g, 0, 0, 16, '#FF4A10', 1);
      fill(g, [-9, 3, -7, -5, 0, -9, 7.4, -4.6, 9, 4, 2, 8.6, -5.4, 8], '#4A1020');
      fill(g, [-7.4, 2.6, -5.6, -4, 0, -7.2, 6, -3.6, 7.2, 3.2, 1.6, 6.8, -4.2, 6.4], '#D82A12');
      line(g, [-6, -1, -1, 1, 0, 6], 2.6, '#FFB02E');
      line(g, [-1, 1, 5.4, -2.8], 2.6, '#FFB02E');
      line(g, [-5, -0.8, -1, 1, 0, 5], 1.1, '#FFF6C8');
      line(g, [-1, 1, 4.6, -2.4], 1.1, '#FFF6C8');
    },
  },
  starfall: {
    deep: '#3A3A9E', main: '#7C8CFF', light: '#FFF3B0', motion: 'fall',
    sign(g) {
      g.translate(-2.4, 2.4);
      star(g, 6.8, '#FFFFFF');
      g.translate(2.4, -2.4);
      line(g, [2, -4.4, 6.4, -8.8], 2, '#FFFFFF');
      line(g, [5, 0, 8.8, -3.8], 1.6, '#FFFFFF');
    },
    mote(g) {
      // the tail points back along the way it fell
      const tail = g.createLinearGradient(-4, 4, 15, -15);
      tail.addColorStop(0, '#CFE0FF');
      tail.addColorStop(1, '#8FA8FF00');
      g.fillStyle = tail;
      g.beginPath();
      poly(g, [-8, 0, 15, -15, 0, 8]);
      g.fill();
      soft(g, -4, 4, 11, '#BFD0FF', 0.9);
      g.translate(-4, 4);
      star(g, 9, '#FFE27A');
      star(g, 5.2, '#FFFFFF');
      g.translate(4, -4);
    },
  },
};

const isSpecial = (v: HammerVisual | HammerId): v is HammerId => v in ELEMENTS;

// ---------------------------------------------------------------- pictures

interface Art {
  charm: Pic;
  mote: Pic;
  /** Light round the head: one picture, or two that take turns. */
  veil: Pic[];
  burst: Pic;
}

/** Units a picture covers, about its own middle. */
const CHARM = 26;
const MOTE = 32;
const VEIL = 150;

const art: Partial<Record<HammerId | 'plain', Art>> = {};
let stack: Pic | null = null;
let halos: Pic | null = null;
let gleam: Pic | null = null;
let flare: Pic | null = null;

function paint(size: number, units: number, draw: (g: Ctx) => void): Pic | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  g.setTransform(size / units, 0, 0, size / units, size / 2, size / 2);
  g.lineJoin = 'round';
  draw(g);
  return c;
}

/** An enamel medal: ink rim, gold ring, the element's colour, its sign and a shine. */
function charmArt(g: Ctx, e: Element): void {
  dot(g, 0, 0, 12.4, INK);
  const ring = g.createLinearGradient(-8, -11, 8, 11);
  ring.addColorStop(0, '#FFF3B8');
  ring.addColorStop(0.45, '#FFC93C');
  ring.addColorStop(1, '#C2700E');
  g.fillStyle = ring;
  g.beginPath();
  g.arc(0, 0, 11.2, 0, TAU);
  g.fill();
  dot(g, 0, 0, 9, INK);
  const face = g.createRadialGradient(-3, -4, 1, 0, 0, 9);
  face.addColorStop(0, e.light);
  face.addColorStop(0.35, e.main);
  face.addColorStop(1, e.deep);
  g.fillStyle = face;
  g.beginPath();
  g.arc(0, 0, 8.3, 0, TAU);
  g.fill();
  g.save();
  g.scale(0.68, 0.68);
  g.shadowColor = 'rgba(20,8,40,0.6)';
  g.shadowBlur = 5;
  g.shadowOffsetY = 2;
  e.sign(g);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.42)';
  g.beginPath();
  g.ellipse(-2.4, -5, 4.6, 2, -0.5, 0, TAU);
  g.fill();
}

/** A thread of lightning round the head from angle a over `span`. */
function thread(g: Ctx, a: number, span: number, seed: number, main: string, light: string): void {
  const pts: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const u = a + (span * i) / 12;
    const r = 1 + (hash(seed + i * 3.7) - 0.5) * 0.22 + Math.sin((i / 12) * Math.PI) * 0.1;
    pts.push(Math.cos(u) * 55 * r, Math.sin(u) * 37 * r);
  }
  g.globalAlpha = 0.35;
  line(g, pts, 8, main);
  g.globalAlpha = 0.9;
  line(g, pts, 3.4, main);
  g.globalAlpha = 1;
  line(g, pts, 1.5, '#FFFFFF');
  const k = 12;
  line(g, [pts[k]!, pts[k + 1]!, pts[k]! * 1.16 + 2, pts[k + 1]! * 1.2 - 3, pts[k]! * 1.26, pts[k + 1]! * 1.36], 1.6, light);
  g.save();
  g.translate(pts[0]!, pts[1]!);
  star(g, 6, '#FFFFFF', 4, 0.2);
  g.restore();
}

/** The light round the head, `frame` 0 or 1. */
function veilArt(g: Ctx, e: Element, frame: number): void {
  switch (e.motion) {
    case 'pull':
      for (let i = 0; i < 3; i++) thread(g, i * 2.1 + frame * 1.05, 1.15, frame * 31 + i * 7 + 2, e.main, e.light);
      return;
    case 'shield': {
      // a bubble of light, brightest at the rim, with a net of cells that fades to the middle
      const glass = g.createRadialGradient(0, 0, 30, 0, 0, 62);
      glass.addColorStop(0, '#4CFFB000');
      glass.addColorStop(0.7, '#4CFFB030');
      glass.addColorStop(0.93, '#7CFFC8B0');
      glass.addColorStop(1, '#4CFFB000');
      g.save();
      g.scale(1, 0.84);
      g.fillStyle = glass;
      g.fillRect(-64, -64, 128, 128);
      g.beginPath();
      g.arc(0, 0, 58, 0, TAU);
      g.clip();
      g.strokeStyle = '#D8FFEE';
      g.lineWidth = 1.3;
      for (let row = -4; row <= 4; row++) {
        for (let col = -4; col <= 4; col++) {
          const x = col * 17.3 + (row % 2 ? 8.65 : 0);
          const y = row * 15;
          const far = Math.hypot(x, y);
          if (far > 64) continue;
          g.globalAlpha = clamp((far - 22) / 46, 0, 0.75);
          g.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * TAU) / 6 + Math.PI / 6;
            if (i) g.lineTo(x + Math.cos(a) * 9.6, y + Math.sin(a) * 9.6);
            else g.moveTo(x + Math.cos(a) * 9.6, y + Math.sin(a) * 9.6);
          }
          g.closePath();
          g.stroke();
        }
      }
      g.restore();
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.strokeStyle = '#FFFFFF';
      g.beginPath();
      g.ellipse(0, 0, 54, 45, 0, Math.PI * 1.08, Math.PI * 1.5);
      g.stroke();
      return;
    }
    case 'glint':
      // a fan of the five colours
      RAINBOW.forEach((c, i) => {
        for (const turn of [0, Math.PI]) {
          const a = -0.42 + i * 0.21 + turn;
          const beam = g.createRadialGradient(0, 0, 12, 0, 0, 72);
          beam.addColorStop(0, `${c}E0`);
          beam.addColorStop(0.65, `${c}90`);
          beam.addColorStop(1, `${c}00`);
          g.fillStyle = beam;
          g.beginPath();
          poly(g, [0, 0, Math.cos(a - 0.105) * 74, Math.sin(a - 0.105) * 74, Math.cos(a + 0.105) * 74, Math.sin(a + 0.105) * 74]);
          g.fill();
        }
      });
      return;
    case 'orbit':
      soft(g, 0, 0, 66, '#5A6CFF', 0.75);
      for (const [w, c, a] of [[5, '#6FD8FF', 0.3], [1.8, '#E0F8FF', 0.9]] as const) {
        g.globalAlpha = a;
        g.beginPath();
        g.ellipse(0, 0, 60, 22, -0.18, 0, TAU);
        g.lineWidth = w;
        g.strokeStyle = c;
        g.stroke();
      }
      return;
    case 'spin':
      // blades of a turning bit
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i * TAU) / 6);
        const blade = g.createLinearGradient(20, 0, 66, 0);
        blade.addColorStop(0, '#FF8A1000');
        blade.addColorStop(0.6, '#FFA52ED8');
        blade.addColorStop(1, '#FFE6A000');
        g.fillStyle = blade;
        g.beginPath();
        g.moveTo(18, 0);
        g.quadraticCurveTo(44, -22, 66, 2);
        g.quadraticCurveTo(46, -4, 18, 14);
        g.fill();
        g.restore();
      }
      return;
    case 'coals':
      soft(g, 0, 6, 70, '#FF3A08', 0.95);
      soft(g, 0, 14, 46, '#FFB02E', 0.75);
      return;
    case 'rise':
      soft(g, 0, 0, 66, '#FF7A10', 0.85);
      soft(g, 0, 8, 40, '#FFE27A', 0.55);
      return;
    case 'float':
      soft(g, 0, 0, 66, '#3CE07A', 0.75);
      return;
    case 'fall':
      soft(g, 0, 0, 68, '#7C8CFF', 0.9);
      soft(g, 0, -6, 36, '#FFF3B0', 0.4);
      return;
  }
}

/** Where the blow lands: a white-hot star with spikes in the element's colour. */
function burstArt(g: Ctx, main: string, light: string): void {
  soft(g, 0, 0, 50, main, 0.85);
  const n = 8;
  for (const [long, waist, color] of [[49, 0.32, main], [40, 0.36, light], [29, 0.44, '#FFFFFF']] as const) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = 0.2 + (i * Math.PI) / n;
      const r = i % 2 ? long * waist : long * (i % 4 ? 0.74 : 1);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
    g.fill();
  }
  soft(g, 0, 0, 22, '#FFFFFF', 1);
}

const BURST = 100;

function bake(id: HammerId | 'plain'): boolean {
  if (art[id]) return true;
  const e = id === 'plain' ? null : ELEMENTS[id];
  const blank = (): Pic | null => paint(2, 2, () => {});
  const charm = e ? paint(112, CHARM, (g) => charmArt(g, e)) : blank();
  const mote = e ? paint(80, MOTE, (g) => e.mote(g)) : blank();
  const first = e ? paint(300, VEIL, (g) => veilArt(g, e, 0)) : blank();
  const burst = paint(256, BURST, (g) => burstArt(g, e?.main ?? '#FF9A1F', e?.light ?? '#FFE58A'));
  if (!charm || !mote || !first || !burst) return true;
  const veil = [first];
  const second = e?.motion === 'pull' ? paint(300, VEIL, (g) => veilArt(g, e, 1)) : null;
  if (second) veil.push(second);
  art[id] = { charm, mote, veil, burst };
  return true;
}

function bakeLights(): boolean {
  gleam ??= paint(128, 64, (g) => {
    soft(g, 0, 0, 16, '#FFFFFF', 0.95);
    star(g, 31, '#FFF3C0', 4, 0.1);
    star(g, 23, '#FFFFFF', 4, 0.13);
    star(g, 11, '#FFFFFF', 4, 0.3, 0);
  });
  flare ??= paint(256, 100, (g) => {
    const light = g.createLinearGradient(-50, 0, 50, 0);
    light.addColorStop(0, '#FFF3C000');
    light.addColorStop(0.4, '#FFF3C0C0');
    light.addColorStop(0.5, '#FFFFFF');
    light.addColorStop(0.6, '#FFF3C0C0');
    light.addColorStop(1, '#FFF3C000');
    g.fillStyle = light;
    g.beginPath();
    poly(g, [-50, 0, 0, -3.4, 50, 0, 0, 3.4]);
    g.fill();
  });
  return true;
}

// ---------------------------------------------------------------- force

/** Bands fit five deep; after that each slot in turn takes the next metal, so Power never runs out of them. */
const SLOTS = 5;
const GAP = 7;
const METALS = [
  ['#FFF6C8', '#FFC22E', '#C8650A', '#FFB020'], // gold
  ['#E9FDFF', '#39C6FF', '#1450C8', '#35C8FF'], // sky steel
  ['#FBE6FF', '#C05CFF', '#5A18B8', '#C060FF'], // violet
  ['#FFE4E8', '#FF4F78', '#A80A44', '#FF5A80'], // ruby
  ['#FFFFFF', '#DFFCEF', '#46B89A', '#C8FFE8'], // star silver
] as const;
const STACK_W = 34;
const STACK_H = 44;
const Q = 4;

const LEVELS_A_BAND = 10;
let bands = 0;
let painted = -1;
/** Seconds since the newest band was won. */
let fresh = 9;

const metalOf = (slot: number, count: number): number =>
  Math.min(METALS.length - 1, Math.floor((count - 1 - slot) / SLOTS));

/** The whole stack is one picture, painted over when a band is won. The canvases are made once. */
function paintBands(): boolean {
  if (typeof document === 'undefined') return true;
  for (const lit of [false, true]) {
    let c = lit ? halos : stack;
    if (!c) {
      c = document.createElement('canvas');
      c.width = STACK_W * Q;
      c.height = STACK_H * Q;
      if (lit) halos = c;
      else stack = c;
    }
    const g = c.getContext('2d');
    if (!g) return true;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(Q, 0, 0, Q, (STACK_W / 2) * Q, 5 * Q);
    for (let slot = 0; slot < Math.min(SLOTS, bands); slot++) {
      const [light, main, deep, glow] = METALS[metalOf(slot, bands)]!;
      const y = slot * GAP;
      if (lit) {
        g.save();
        g.translate(0, y);
        g.scale(1.7, 0.7);
        soft(g, 0, 0, 9.6, glow, 1);
        g.restore();
        continue;
      }
      g.fillStyle = INK;
      g.beginPath();
      roundRect(g, -9.6, y - 3.1, 19.2, 6.2, 2.6);
      g.fill();
      const metal = g.createLinearGradient(-8.4, 0, 8.4, 0);
      metal.addColorStop(0, main);
      metal.addColorStop(0.28, light);
      metal.addColorStop(0.55, main);
      metal.addColorStop(1, deep);
      g.fillStyle = metal;
      g.beginPath();
      roundRect(g, -8.4, y - 2, 16.8, 4, 1.7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(-6, y - 1.4, 6.4, 1);
    }
  }
  painted = bands;
  return true;
}

/** The Power level of the hammer in the player's hand. */
export function setHammerForce(level: number): void {
  const now = Math.max(0, Math.floor(level / LEVELS_A_BAND));
  if (now === bands) return;
  if (now > bands && painted >= 0) fresh = 0;
  bands = now;
}

const calmQuery =
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const calm = (): boolean => !!calmQuery?.matches;

// ---------------------------------------------------------------- on the hammer
// Both are called inside the hammer's own space: grip at (0,0), y down, 100 units to a length.

/** Copy a picture of `units` about its middle to (x, y). */
function stamp(ctx: Ctx, img: Pic, x: number, y: number, units: number, alpha: number, turn = 0): void {
  if (alpha <= 0.02) return;
  ctx.globalAlpha = Math.min(1, alpha);
  if (turn) {
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.drawImage(img, -units / 2, -units / 2, units, units);
    ctx.rotate(-turn);
    ctx.translate(-x, -y);
  } else ctx.drawImage(img, x - units / 2, y - units / 2, units, units);
}

/** Up to six loose pieces about the head, on this side of it. */
function motes(ctx: Ctx, e: Element, img: Pic, t: number, front: boolean, base: number): void {
  if (e.motion === 'orbit' || e.motion === 'coals') {
    const coals = e.motion === 'coals';
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = t * (coals ? 0.9 : 1.6) + (i * TAU) / n;
      const near = Math.sin(a);
      if (near >= 0 !== front) continue;
      const x = Math.cos(a) * 64;
      const y = HY + near * 22 - Math.cos(a) * 11 + (coals ? 6 + Math.sin(t * 2 + i) * 3 : 0);
      stamp(ctx, img, x, y, (coals ? 27 : 30) * (0.86 + near * 0.2), base * (front ? 1 : 0.75), coals ? i * 1.3 : Math.sin(t + i) * 0.4);
    }
    return;
  }
  if (!front) return;
  if (e.motion === 'fall') {
    for (let i = 0; i < 4; i++) {
      const p = (t * 0.55 + i / 4) % 1;
      stamp(ctx, img, 50 - p * 84 + ((i * 29) % 34) - 8, HY - 52 + p * 92, 31, base * Math.sin(p * Math.PI) * 1.5);
    }
  } else if (e.motion === 'rise' || e.motion === 'float') {
    const float = e.motion === 'float';
    const n = float ? 4 : 5;
    for (let i = 0; i < n; i++) {
      const p = (t * (float ? 0.34 : 0.7) + i / n) % 1;
      const x = -42 + ((i * 41) % 86) + Math.sin(t * 2.2 + i * 2) * 5;
      stamp(ctx, img, x, HY + 28 - p * 84, float ? 25 : 31 * (1.1 - p * 0.55), base * Math.sin(p * Math.PI) * 1.5, float ? Math.sin(t * 1.4 + i) * 0.5 : 0);
    }
  } else if (e.motion === 'pull') {
    // bolts drawn in to the striking face
    for (let i = 0; i < 3; i++) {
      const p = (t * 1.1 + i / 3) % 1;
      const a = Math.PI + (i - 1) * 0.6;
      const d = 34 * (1 - p * p);
      stamp(ctx, img, -46 + Math.cos(a) * d, HY + Math.sin(a) * d, 23, base * p * 1.4, i * 0.7);
    }
  } else if (e.motion === 'glint') {
    for (let i = 0; i < 3; i++) {
      const a = t * 0.9 + (i * TAU) / 3;
      stamp(ctx, img, Math.cos(a) * 60, HY + Math.sin(a) * 38, 30, base * (0.8 + 0.2 * Math.sin(t * 5 + i)), a);
    }
  } else if (e.motion === 'spin') {
    for (let i = 0; i < 4; i++) {
      const a = -t * 5 - (i * TAU) / 4;
      stamp(ctx, img, Math.cos(a) * 60, HY + Math.sin(a) * 44, 30, base, a - Math.PI / 2);
    }
  } else if (e.motion === 'shield') {
    const a = t * 1.3;
    if (gleam) stamp(ctx, gleam, Math.cos(a) * 54, HY + Math.sin(a) * 45, 26, base * 0.95);
  }
}

/**
 * Behind the hammer. `full`: the shape is not the special hammer's own, so its element shows in full.
 */
export function drawElementBack(ctx: Ctx, visual: HammerVisual, pose: Held, time: number, full: boolean): void {
  if (pose.ghost || !full || !isSpecial(visual)) return;
  const a = art[visual];
  if (!a) return;
  const e = ELEMENTS[visual];
  const t = calm() ? 0 : time;
  const base = ctx.globalAlpha;
  if (e.motion !== 'pull' && e.motion !== 'shield') {
    const turn = e.motion === 'spin' ? -t * 5 : e.motion === 'glint' ? t * 0.5 : 0;
    stamp(ctx, a.veil[0]!, 0, HY, VEIL * 1.32, base * (0.85 + 0.15 * Math.sin(t * 3.1)), turn);
  }
  motes(ctx, e, a.mote, t, false, base);
  ctx.globalAlpha = base;
}

/** Room for the bands: from under the head (a deep one pushes them down) to over the pommel. */
const TOP = -45;

/** The bands of force on the haft. Drawn before the head where the caller can, so it may hide them as it squashes. */
export function drawForceBands(ctx: Ctx, pose: Held, time: number, top = TOP): void {
  if (pose.ghost || painted < 0) return;
  if (painted !== bands) paintBands(); // Power was bought a moment ago
  if (!bands || !stack || !halos) return;
  const base = ctx.globalAlpha;
  const t = calm() ? 0 : time;
  const y = clamp(top, TOP, -15) - 5;
  // the light under the bands breathes, and swells as the blow comes down
  const down = clamp(-pose.angle, 0, 1);
  ctx.globalAlpha = base * Math.min(1, 0.55 + 0.2 * Math.sin(t * 3.4) + 0.4 * down);
  ctx.drawImage(halos, -STACK_W / 2, y, STACK_W, STACK_H);
  ctx.globalAlpha = base;
  ctx.drawImage(stack, -STACK_W / 2, y, STACK_W, STACK_H);
  if (gleam) {
    // a spark climbs the bands towards the head; a new one arrives with a big star
    const rows = Math.min(SLOTS, painted);
    const p = (t * 0.55) % 1.6;
    if (p < 1) stamp(ctx, gleam, -3, y + 5 + (rows - 1) * GAP * (1 - p), 17, base * Math.sin(p * Math.PI));
    if (fresh < 1.1) {
      const slot = (painted - 1) % SLOTS;
      const k = fresh / 1.1;
      stamp(ctx, gleam, 0, y + 5 + slot * GAP, 76 * easeOutBack(Math.min(1, k * 2.4)), base * (1 - k * k), k * 1.2);
    }
  }
  ctx.globalAlpha = base;
}

const CORD = 9;

/** In front of the hammer: the element's lights, its charm on a cord, and the gleam of the wind-up. */
export function drawElementFront(ctx: Ctx, visual: HammerVisual, pose: Held, time: number, full: boolean, top = TOP): void {
  if (pose.ghost) return;
  const base = ctx.globalAlpha;
  const t = calm() ? 0 : time;
  if (isSpecial(visual) && art[visual]) {
    const a = art[visual]!;
    const e = ELEMENTS[visual];
    if (full) {
      if (e.motion === 'pull') {
        // a crackle: the threads jump, and dim between some jumps
        const step = Math.floor(t * 12);
        stamp(ctx, a.veil[step % 2]!, 0, HY, VEIL, base * (hash(step) > 0.25 ? 1 : 0.45), (step % 5) * 0.12);
      } else if (e.motion === 'shield') {
        stamp(ctx, a.veil[0]!, 0, HY, VEIL * (1 + 0.025 * Math.sin(t * 2.6)), base * (0.78 + 0.22 * Math.sin(t * 2.6)));
      }
      motes(ctx, e, a.mote, t, true, base);
    }
    // the charm hangs straight down however the hammer is held, and sways a little
    ctx.globalAlpha = base;
    const y = clamp(top, TOP, -15) - 4;
    const hang = -pose.angle + Math.sin(t * 2.3) * 0.16;
    const x1 = 14;
    const cx = x1 - Math.sin(hang) * (CORD + 9);
    const cy = y + 1 + Math.cos(hang) * (CORD + 9);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(x1, y + 1);
    ctx.lineTo(cx, cy);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#FFD452';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    stamp(ctx, a.charm, cx, cy, CHARM, base, hang);
  }
  const g = pose.gleam ?? 0;
  if (g > 0.02 && gleam) stamp(ctx, gleam, -33, HY - 21, 74 * g, base * Math.min(1, g * 1.4), g * 0.7);
  ctx.globalAlpha = base;
  if (onStage) follow(visual, pose);
}

// ---------------------------------------------------------------- the trail and the blow
/** What is left of the element's burst under the burst of a worn skin: that one is what the player chose to see. */
const BESIDE_SKIN = 0.3;

const DUST = 8;
const dustX = new Float32Array(DUST);
const dustY = new Float32Array(DUST);
const dustAge = new Float32Array(DUST).fill(9);
let next = 0;
let lastX = 0;
let lastY = 0;
let falling = false;
let onStage = false;
let blow = 9;
let blowForce = 0;
let held: HammerId | 'plain' = 'plain';
const BLOW = 0.5;

/** Pieces of the element shaken loose along the way down. */
function follow(visual: HammerVisual, pose: Held): void {
  held = isSpecial(visual) ? visual : 'plain';
  const x = pose.x + Math.sin(pose.angle) * pose.length * 0.86;
  const y = pose.y - Math.cos(pose.angle) * pose.length * 0.86;
  if (falling && held !== 'plain' && !calm()) {
    for (let i = 1; i <= 2; i++) {
      dustX[next] = lastX + ((x - lastX) * i) / 2 + (hash(next * 3.3 + x) - 0.5) * pose.length * 0.22;
      dustY[next] = lastY + ((y - lastY) * i) / 2 + (hash(next * 5.1 + y) - 0.5) * pose.length * 0.22;
      dustAge[next] = 0;
      next = (next + 1) % DUST;
    }
  }
  lastX = x;
  lastY = y;
}

const jobs: Array<() => boolean> = [
  bakeLights, paintBands, () => bake('plain'), ...(Object.keys(ELEMENTS) as HammerId[]).map((id) => () => bake(id)),
];
let job = 0;

addLayer({
  handle(e) {
    if (e.type === 'reset') blow = 9;
    if (e.type !== 'impact' || e.isAuto) return;
    blow = e.grade === 'MISS' ? 9 : 0;
    // every band of Power opens the flash wider; a fine blow opens it wider still
    blowForce = Math.min(10, bands) + (e.grade === 'JACKPOT' ? 2.5 : e.grade === 'PERFECT' ? 1.2 : 0);
  },

  update(dt, view) {
    blow += dt;
    fresh += dt;
    for (let i = 0; i < DUST; i++) dustAge[i]! += dt;
    falling = !!view.swing && !view.swing.isAuto && view.swing.t > 0.5;
    setHammerForce(view.hammerLevel);
    // one picture a frame, and only while the bench is still
    if (job >= jobs.length || view.phase !== 'IDLE' || view.split || view.swing || view.time - view.geode.spawnedAt < 0.8) return;
    if (jobs[job]!()) job++;
  },

  drawBack() {
    onStage = true;
  },

  drawFront(ctx, view, stage) {
    onStage = false;
    if (view.frenzy || view.recut) return;
    const a = art[held];
    if (!a) return;
    if (held !== 'plain') {
      const size = stage.hammer.length * 0.2;
      for (let i = 0; i < DUST; i++) {
        const k = dustAge[i]! / 0.42;
        if (k < 1) stamp(ctx, a.mote, dustX[i]!, dustY[i]! + k * k * size * 0.8, size * (1.15 - k * 0.6), 1 - k * k, k * 2 + i);
      }
    }
    if (blow < BLOW) drawBlow(ctx, stage.hammer.impact.x, stage.hammer.impact.y, stage.geode.r, a);
    ctx.globalAlpha = 1;
  },
});

/** The flash where the head lands: five steps in size and light by Power alone, then the element flies out. */
function drawBlow(ctx: Ctx, x: number, y: number, r: number, a: Art): void {
  const still = calm();
  const k = clamp(blow / 0.2, 0, 1);
  // (small on purpose: at the contact the stone is what is looked at, so Power shows in the light's spikes)
  const size = r * (0.44 + 0.016 * blowForce);
  if (k < 1) {
    const open = still ? 1 : 0.72 + 0.4 * easeOutCubic(k);
    stamp(ctx, a.burst, x, y, size * open, (0.8 + 0.02 * blowForce) * (1 - k * k) * (wornSkin() ? BESIDE_SKIN : 1), still ? 0 : k * 0.35);
    if (flare && !still && blowForce >= 1) {
      const long = size * (1.1 + 0.06 * blowForce) * (0.6 + 0.6 * k);
      stamp(ctx, flare, x, y, long, 1 - k, -0.38);
      if (blowForce >= 3) stamp(ctx, flare, x, y, long * 0.8, 1 - k, 1.19);
      if (blowForce >= 6) stamp(ctx, flare, x, y, long * 0.7, 1 - k, 0.4);
    }
  }
  if (held === 'plain' || still) return;
  const p = blow / BLOW;
  const out = easeOutCubic(p);
  for (let i = 0; i < 6; i++) {
    // up and away from the rock, never across the find
    const turn = -Math.PI * 0.95 + (i / 5) * Math.PI * 1.1;
    const far = r * (0.2 + (0.62 + 0.24 * ((i * 7) % 3) / 2) * out);
    stamp(ctx, a.mote, x + Math.cos(turn) * far, y + Math.sin(turn) * far + p * p * r * 0.34, r * 0.3 * (1 - p * 0.55), 1 - p * p, turn + p * 3);
  }
}
