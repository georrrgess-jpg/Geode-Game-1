/** What makes each of the eight places look like itself: rock grain, surface detail and adornments. */
import type { Silhouette } from '../shared/types';
import { INK } from '../shared/theme';
import {
  TAU, type Ctx, type Pt, alpha, fillPoly, glint, glow, mix, strokeLine, tracePoly, traceSmooth,
} from './geodeUtil';
import {
  type Geometry, type RockStyle, FLOOR, metalVein, rimPoint, shard, speckle, strokeFlow, tracePath, wander,
} from './geodeShell';

type Paint = (ctx: Ctx, geo: Geometry, r: () => number, lw: number) => void;

export interface TierLook {
  rock: RockStyle;
  /** Key and bounce rim colours. */
  rim: string;
  bounce: string;
  /** Behind the body. */
  back?: Paint;
  /** On the surface, clipped to the silhouette, before shading. */
  face: Paint;
  /** After the ink outline, unclipped. */
  front?: Paint;
}

// ---------- Small pieces ----------
/** An irregular lit stone with a top plane, used for columns' rubble, pebbles and slabs. */
function lump(
  ctx: Ctx, r: () => number, x: number, y: number, rx: number, ry: number, cols: [string, string, string], lw: number,
): void {
  const pts: Pt[] = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * TAU;
    const d = 0.82 + r() * 0.34;
    return [x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d] as Pt;
  });
  fillPoly(ctx, pts, cols[1]);
  fillPoly(ctx, [pts[4]!, pts[5]!, pts[6]!, pts[7]!, [x, y]], cols[2]);
  fillPoly(ctx, [pts[0]!, pts[1]!, pts[2]!, pts[3]!, [x + rx * 0.1, y + ry * 0.1]], cols[0]);
  ctx.beginPath();
  tracePoly(ctx, pts);
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
}

function pit(ctx: Ctx, x: number, y: number, s: number, dark: string, lip: string): void {
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(x, y, s, s * 0.72, -0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = lip;
  ctx.lineWidth = s * 0.34;
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.12, s, s * 0.72, -0.3, 0.3, 2.7);
  ctx.stroke();
}

/** Tapering cracks with light inside them. */
function fissure(ctx: Ctx, pts: Pt[], outer: string, mid: string, core: string, w: number): void {
  strokeLine(ctx, pts, alpha(outer, 0.2), w * 4.6);
  strokeLine(ctx, pts, alpha(outer, 0.45), w * 2.4);
  strokeLine(ctx, pts, '#140616', w * 1.5);
  strokeLine(ctx, pts, mid, w);
  strokeLine(ctx, pts, core, w * 0.36);
}

// ---------- 1 River Pebble ----------
const pebble: TierLook = {
  rock: { cells: 9, facet: 0.34, rough: 0.3, bevel: 0.3 },
  rim: '#FFF8E4',
  bounce: '#E8BE8C',
  face(ctx, _geo, r) {
    speckle(ctx, r, 170, ['rgba(52,56,90,0.42)', 'rgba(255,248,232,0.6)', 'rgba(180,122,90,0.42)', 'rgba(52,56,90,0.24)'], 0.007, 0.038);
    // Quartz bands that wrap round the stone, curving with its volume.
    const band = (y: number, sag: number, w: number): void => {
      const path = (dy: number, col: string, width: number): void => {
        ctx.beginPath();
        ctx.moveTo(-1.2, y - 0.02 + dy);
        ctx.bezierCurveTo(-0.55, y + sag + dy, 0.3, y + sag * 0.9 + dy - 0.1, 1.2, y - 0.38 + dy);
        ctx.strokeStyle = col;
        ctx.lineWidth = width;
        ctx.stroke();
      };
      path(w * 0.22, 'rgba(34,34,66,0.5)', w * 1.2);
      path(0, '#E7E0D2', w);
      path(-w * 0.2, '#FFFFFF', w * 0.3);
      path(w * 0.26, 'rgba(150,120,130,0.5)', w * 0.18);
    };
    band(0.14, 0.34, 0.11);
    band(0.34, 0.33, 0.036);
    pit(ctx, 0.44, 0.44, 0.052, 'rgba(40,44,72,0.7)', 'rgba(255,250,235,0.7)');
    pit(ctx, -0.5, -0.12, 0.036, 'rgba(40,44,72,0.65)', 'rgba(255,250,235,0.7)');
    pit(ctx, 0.2, -0.4, 0.024, 'rgba(40,44,72,0.6)', 'rgba(255,250,235,0.7)');
    // Beads of river water.
    for (const [x, y, s] of [[0.34, -0.34, 0.062], [0.47, -0.2, 0.032], [-0.28, 0.54, 0.044]] as const) {
      ctx.fillStyle = 'rgba(30,40,80,0.35)';
      ctx.beginPath();
      ctx.ellipse(x + s * 0.3, y + s * 0.45, s * 0.95, s * 0.85, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,232,255,0.6)';
      ctx.beginPath();
      ctx.arc(x, y, s, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x - s * 0.34, y - s * 0.36, s * 0.34, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + s * 0.3, y + s * 0.36, s * 0.14, 0, TAU);
      ctx.fill();
    }
  },
  front(ctx, _geo, r, lw) {
    // Reeds and a couple of river stones at its foot.
    for (let i = 0; i < 6; i++) {
      const x = -0.86 + i * 0.045 + (r() - 0.5) * 0.03;
      const h = 0.18 + r() * 0.2;
      const lean = -0.16 + i * 0.045;
      const blade: Pt[] = [[x - 0.03, FLOOR + 0.02], [x + lean, FLOOR - h], [x + 0.03, FLOOR + 0.02]];
      fillPoly(ctx, blade, i % 2 ? '#4FB06A' : '#2F8657');
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw * 0.45;
      ctx.stroke();
    }
    lump(ctx, r, -0.66, FLOOR - 0.01, 0.15, 0.085, ['#C9CFDA', '#9BA2B4', '#6C7390'], lw);
    lump(ctx, r, 0.72, FLOOR, 0.11, 0.065, ['#DCC9B0', '#B39C86', '#80695F'], lw);
    lump(ctx, r, 0.89, FLOOR + 0.03, 0.065, 0.042, ['#C9CFDA', '#9BA2B4', '#6C7390'], lw);
  },
};

// ---------- 2 Basalt Cobble ----------
/** One six-sided basalt column standing behind the cobble. */
function column(ctx: Ctx, x: number, top: number, bottom: number, w: number, lw: number): void {
  const h = w * 0.42;
  const cap: Pt[] = [
    [x - w, top], [x - w * 0.5, top - h], [x + w * 0.5, top - h], [x + w, top], [x + w * 0.5, top + h], [x - w * 0.5, top + h],
  ];
  fillPoly(ctx, [cap[0]!, cap[5]!, [x - w * 0.5, bottom], [x - w, bottom]], '#56667F');
  fillPoly(ctx, [cap[5]!, cap[4]!, [x + w * 0.5, bottom], [x - w * 0.5, bottom]], '#3C4A63');
  fillPoly(ctx, [cap[4]!, cap[3]!, [x + w, bottom], [x + w * 0.5, bottom]], '#232D45');
  fillPoly(ctx, cap, '#93A5C0');
  fillPoly(ctx, [cap[0]!, cap[1]!, cap[2]!, [x, top]], '#B9C9DF');
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.8;
  ctx.beginPath();
  tracePoly(ctx, cap);
  ctx.moveTo(x - w, top);
  ctx.lineTo(x - w, bottom);
  ctx.moveTo(x - w * 0.5, top + h);
  ctx.lineTo(x - w * 0.5, bottom);
  ctx.moveTo(x + w * 0.5, top + h);
  ctx.lineTo(x + w * 0.5, bottom);
  ctx.moveTo(x + w, top);
  ctx.lineTo(x + w, bottom);
  ctx.stroke();
}

const cobble: TierLook = {
  rock: { cells: 18, slab: 0.42, rough: 0.5, facet: 0.92, bevel: 1.1 },
  rim: '#DCE8FF',
  bounce: '#F0A860',
  back(ctx, _geo, _r, lw) {
    column(ctx, -0.42, -0.83, 0, 0.16, lw);
    column(ctx, 0.34, -0.9, 0, 0.17, lw);
    column(ctx, -0.1, -1.01, 0, 0.18, lw);
    column(ctx, 0.66, -0.64, 0.1, 0.13, lw);
    column(ctx, -0.72, -0.58, 0.1, 0.12, lw);
  },
  face(ctx, _geo, r) {
    speckle(ctx, r, 110, ['rgba(10,14,30,0.5)', 'rgba(180,196,220,0.4)'], 0.007, 0.03);
    for (let i = 0; i < 11; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * 0.74;
      pit(ctx, Math.cos(a) * d, Math.sin(a) * d * 0.82 + 0.05, 0.022 + r() * 0.04, 'rgba(10,13,28,0.75)', 'rgba(200,214,235,0.6)');
    }
    // Amber lichen crusts with bright spores.
    for (const [cx, cy, size] of [[0.42, -0.4, 0.23], [-0.55, 0.38, 0.19], [0.58, 0.48, 0.11]] as const) {
      const crust = (scale: number, fill: string, dy: number): void => {
        const pts: Pt[] = Array.from({ length: 17 }, (_, j) => {
          const a = (j / 17) * TAU;
          const d = size * scale * (j % 2 ? 0.6 : 1) * (0.7 + r() * 0.55);
          return [cx + Math.cos(a) * d * 1.25, cy + dy + Math.sin(a) * d * 0.78] as Pt;
        });
        ctx.beginPath();
        traceSmooth(ctx, pts);
        ctx.fillStyle = fill;
        ctx.fill();
      };
      crust(1.1, 'rgba(96,48,6,0.7)', 0.025);
      crust(1, '#D98B14', 0);
      crust(0.58, '#FFC646', -0.022);
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 ? '#FFF0B0' : '#9A5206';
        ctx.beginPath();
        ctx.arc(cx + (r() - 0.5) * size * 2.1, cy + (r() - 0.5) * size * 1.3, 0.009 + r() * 0.014, 0, TAU);
        ctx.fill();
      }
    }
    // Heat still sleeping in one joint.
    fissure(ctx, wander(r, -0.5, -0.05, 1.45, 5, 0.12, 0.6), '#FF8A1E', '#D9731A', '#FFD27A', 0.02);
  },
  front(ctx, _geo, r, lw) {
    column(ctx, -0.82, 0.6, FLOOR + 0.03, 0.1, lw);
    column(ctx, -0.64, 0.73, FLOOR + 0.05, 0.085, lw);
    lump(ctx, r, 0.78, FLOOR - 0.01, 0.13, 0.08, ['#8FA2BE', '#53627C', '#2C3650'], lw);
  },
};

// ---------- 3 Sunlit Sandstone ----------
const sandstone: TierLook = {
  rock: { cells: 11, slab: 2.4, rough: 0.4, facet: 0.48, bevel: 0.5 },
  rim: '#FFF0C0',
  bounce: '#FF9A62',
  face(ctx, _geo, r) {
    const phase = r() * TAU;
    // Strata sag toward the sides so they read as rings round a solid.
    const line = (y: number, i: number): Pt[] => Array.from({ length: 17 }, (_, s) => {
      const x = -1.2 + (s / 16) * 2.4;
      return [x, y + x * x * 0.14 - 0.06 + Math.sin(x * 2.6 + phase + i * 0.9) * 0.04 + Math.sin(x * 7 + i) * 0.012 + x * 0.03] as Pt;
    });
    const ys = [-0.86, -0.6, -0.44, -0.24, -0.06, 0.12, 0.3, 0.46, 0.62, 1.1];
    const tones = [
      'rgba(255,224,150,0.6)', 'rgba(150,56,18,0.62)', 'rgba(255,190,86,0.45)', 'rgba(196,76,40,0.6)',
      'rgba(255,234,180,0.62)', 'rgba(120,40,24,0.55)', 'rgba(255,200,110,0.4)', 'rgba(170,62,30,0.6)', 'rgba(96,30,20,0.55)',
    ];
    for (let i = 0; i < ys.length - 1; i++) {
      fillPoly(ctx, [...line(ys[i]!, i), ...line(ys[i + 1]!, i + 1).reverse()], tones[i]!);
    }
    for (let i = 0; i < ys.length - 1; i++) {
      const a = line(ys[i]!, i);
      strokeLine(ctx, a.map(([x, y]) => [x, y - 0.02] as Pt), 'rgba(72,22,10,0.75)', 0.026);
      strokeLine(ctx, a.map(([x, y]) => [x, y + 0.008] as Pt), 'rgba(255,238,190,0.85)', 0.022);
      if (i % 2) strokeLine(ctx, a.map(([x, y]) => [x, y + 0.04] as Pt), 'rgba(110,38,14,0.4)', 0.012);
    }
    speckle(ctx, r, 190, ['rgba(110,40,12,0.55)', 'rgba(255,240,200,0.7)'], 0.005, 0.02);
    // A sun carved long ago.
    const sun = (dx: number, dy: number, col: string): void => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.028;
      ctx.beginPath();
      ctx.arc(-0.3 + dx, 0.04 + dy, 0.075, 0, TAU);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        ctx.moveTo(-0.3 + dx + Math.cos(a) * 0.11, 0.04 + dy + Math.sin(a) * 0.11);
        ctx.lineTo(-0.3 + dx + Math.cos(a) * 0.165, 0.04 + dy + Math.sin(a) * 0.165);
      }
      ctx.stroke();
    };
    sun(0.012, 0.016, 'rgba(255,240,196,0.9)');
    sun(0, 0, 'rgba(90,30,10,0.85)');
    // Jade pockets.
    for (const [x, y, s] of [[0.4, 0.22, 0.09], [0.55, 0.3, 0.055], [-0.55, 0.5, 0.06]] as const) {
      const d: Pt[] = [[x, y - s], [x + s * 0.9, y - s * 0.2], [x + s * 0.5, y + s * 0.8], [x - s * 0.6, y + s * 0.7], [x - s * 0.85, y - s * 0.25]];
      fillPoly(ctx, d, '#0E9F6A');
      fillPoly(ctx, [d[0]!, d[1]!, [x, y]], '#63E8AE');
      fillPoly(ctx, [d[4]!, d[0]!, [x, y]], '#B5F9DA');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.018;
      ctx.stroke();
      ctx.beginPath();
      tracePoly(ctx, d);
      ctx.stroke();
    }
  },
  front(ctx, geo, r, lw) {
    // Moss cap with blossoms draped over the crown.
    const top = Array.from({ length: 9 }, (_, i) => rimPoint(geo, -142 + i * 11.5));
    const first = top[0]!;
    const last = top[top.length - 1]!;
    const over: Pt[] = top.map(([x, y], i) => [x * 1.02, y - (i % 2 ? 0.08 : 0.035) - r() * 0.02]);
    const shape = (): void => {
      ctx.beginPath();
      ctx.moveTo(first[0] - 0.02, first[1] + 0.05);
      let [px, py] = first;
      for (const [x, y] of over) {
        ctx.quadraticCurveTo((px + x) / 2, Math.min(py, y) - 0.05, x, y);
        px = x;
        py = y;
      }
      ctx.quadraticCurveTo(last[0] + 0.08, last[1] - 0.02, last[0] + 0.02, last[1] + 0.08);
      px = last[0] + 0.02;
      py = last[1] + 0.08;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        const x = last[0] + (first[0] - last[0]) * t;
        const y = last[1] + (first[1] - last[1]) * t + 0.07 - Math.sin(t * Math.PI) * 0.04;
        ctx.quadraticCurveTo((px + x) / 2, Math.max(py, y) + (i % 2 ? 0.19 : 0.07), x, y);
        px = x;
        py = y;
      }
      ctx.closePath();
    };
    shape();
    const g = ctx.createLinearGradient(-0.4, -1.0, -0.1, -0.5);
    g.addColorStop(0, '#8BF0A6');
    g.addColorStop(0.45, '#23AD6E');
    g.addColorStop(1, '#0B5A42');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 60; i++) {
      const x = -0.7 + r() * 1.4;
      const y = -1.02 + r() * 0.5;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(6,66,44,0.6)' : 'rgba(196,252,190,0.75)';
      ctx.beginPath();
      ctx.arc(x, y, 0.008 + r() * 0.018, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    shape();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
    for (const i of [2, 6]) {
      const [x, ay] = over[i]!;
      const y = ay + 0.07;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU;
        ctx.fillStyle = '#FFF4E2';
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 0.035, y + Math.sin(a) * 0.035, 0.029, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#FFB020';
      ctx.beginPath();
      ctx.arc(x, y, 0.024, 0, TAU);
      ctx.fill();
    }
    // A little barrel cactus keeping it company.
    const cx = 0.78;
    ctx.beginPath();
    ctx.ellipse(cx, FLOOR - 0.1, 0.095, 0.13, 0, 0, TAU);
    ctx.fillStyle = '#2E9E62';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.75;
    ctx.stroke();
    for (const dx of [-0.045, 0, 0.045]) strokeLine(ctx, [[cx + dx * 0.6, FLOOR - 0.22], [cx + dx * 1.4, FLOOR - 0.1], [cx + dx * 0.8, FLOOR]], '#8BE59A', 0.014);
    glint(ctx, cx, FLOOR - 0.235, 0.06, '#FF8FB1', 1);
    lump(ctx, r, -0.74, FLOOR, 0.14, 0.075, ['#FFCF80', '#D98A3C', '#8E4A22'], lw);
  },
};

// ---------- 4 Deep Amethyst ----------
const slate: TierLook = {
  rock: { cells: 17, slab: 2.8, tilt: -0.36, rough: 0.6, facet: 0.94, bevel: 1.15 },
  rim: '#E6D4FF',
  bounce: '#C05CE8',
  back(ctx, geo, _r, lw) {
    // Split slate sheets jutting from the sides.
    const sheet = (deg: number, len: number, turn: number): void => {
      const [x, y] = rimPoint(geo, deg, 0.86);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      const pts: Pt[] = [[-0.05, -0.1], [len, -0.05], [len * 0.82, 0.05], [-0.05, 0.11]];
      fillPoly(ctx, pts, '#35244F');
      fillPoly(ctx, [pts[0]!, pts[1]!, [len * 0.4, 0]], '#8A6CB8');
      ctx.beginPath();
      tracePoly(ctx, pts);
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw * 0.85;
      ctx.stroke();
      ctx.restore();
    };
    sheet(-150, 0.34, -2.85);
    sheet(-25, 0.38, -0.34);
    sheet(-104, 0.3, -1.9);
    sheet(14, 0.27, -0.12);
  },
  face(ctx, _geo, r) {
    // Thin lilac bedding veins that glow.
    for (const [y, dir] of [[0.34, -0.34], [-0.2, -0.3]] as const) {
      const v = wander(r, -1.05, y + 0.1, dir, 11, 0.21, 0.55);
      strokeFlow(ctx, v, 'rgba(214,80,246,0.2)', 0.13);
      strokeFlow(ctx, v, 'rgba(220,110,246,0.55)', 0.05);
      strokeFlow(ctx, v, '#E58BFF', 0.022);
      strokeFlow(ctx, v, '#FFE4FF', 0.008);
    }
    for (let i = 0; i < 4; i++) {
      strokeFlow(ctx, wander(r, -1 + r(), -0.7 + i * 0.36, -0.34, 6, 0.15, 0.5), 'rgba(200,170,245,0.35)', 0.012);
    }
    speckle(ctx, r, 90, ['rgba(231,190,255,0.7)', 'rgba(10,4,22,0.45)'], 0.005, 0.017);
    for (let i = 0; i < 5; i++) glint(ctx, (r() - 0.5) * 1.3, (r() - 0.55) * 1.2, 0.028 + r() * 0.03, '#F6D8FF', 0.9);
  },
  front(ctx, _geo, r, lw) {
    lump(ctx, r, -0.74, FLOOR - 0.01, 0.17, 0.075, ['#8A6CB8', '#4A336E', '#241640'], lw);
    lump(ctx, r, 0.74, FLOOR, 0.14, 0.085, ['#8A6CB8', '#4A336E', '#241640'], lw);
    lump(ctx, r, 0.93, FLOOR + 0.03, 0.07, 0.045, ['#8A6CB8', '#4A336E', '#241640'], lw);
  },
};

// ---------- 5 Frost ----------
function icicle(ctx: Ctx, x: number, y: number, len: number, w: number, lw: number): void {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.4, y + len * 0.5, x, y + len);
  ctx.quadraticCurveTo(x + w * 0.45, y + len * 0.45, x + w, y);
  ctx.closePath();
  ctx.fillStyle = '#A9E4FA';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.55;
  ctx.stroke();
  strokeLine(ctx, [[x - w * 0.35, y + len * 0.08], [x - w * 0.1, y + len * 0.66]], '#FFFFFF', w * 0.4);
}

const frost: TierLook = {
  rock: { cells: 15, rough: 0.75, facet: 0.93, bevel: 1.1 },
  rim: '#FFFFFF',
  bounce: '#54E8FF',
  back(ctx, geo, r, lw) {
    // Great slabs of glacier ice frozen onto its shoulders.
    const slab = (deg: number, s: number): void => {
      const [x, y] = rimPoint(geo, deg, 0.96);
      lump(ctx, r, x, y, s, s * 0.82, ['#F2FDFF', '#A7DCF5', '#5E9CCB'], lw);
    };
    slab(-156, 0.21);
    slab(-24, 0.23);
    slab(8, 0.15);
    slab(172, 0.16);
    slab(-116, 0.13);
  },
  face(ctx, _geo, r) {
    glow(ctx, -0.12, 0.08, 0.6, [150, 240, 255], 0.55);
    glow(ctx, 0.34, 0.38, 0.36, [60, 220, 255], 0.5);
    speckle(ctx, r, 130, ['rgba(255,255,255,0.8)', 'rgba(160,234,255,0.6)', 'rgba(20,40,84,0.3)'], 0.005, 0.019);
    // Frost ferns.
    for (const [x, y, dir] of [[-0.82, 0.42, -0.55], [0.8, 0.16, 3.55], [-0.1, 0.76, -1.45]] as const) {
      const v = wander(r, x, y, dir, 6, 0.11, 0.35);
      strokeLine(ctx, v, 'rgba(240,254,255,0.85)', 0.016);
      v.forEach(([px, py], i) => {
        if (i === 0 || i === v.length - 1) return;
        const s = 0.11 * (1 - i / v.length);
        for (const turn of [-0.95, 0.95]) {
          strokeLine(ctx, [[px, py], [px + Math.cos(dir + turn) * s, py + Math.sin(dir + turn) * s]], 'rgba(232,252,255,0.75)', 0.01);
        }
      });
    }
    fillPoly(ctx, [[-0.72, -0.1], [-0.4, -0.66], [-0.34, -0.62], [-0.62, -0.08]], 'rgba(255,255,255,0.4)');
    fillPoly(ctx, [[0.42, -0.5], [0.66, -0.2], [0.6, -0.18], [0.38, -0.42]], 'rgba(255,255,255,0.3)');
  },
  front(ctx, geo, r, lw) {
    const arc = Array.from({ length: 11 }, (_, i) => rimPoint(geo, -158 + i * 13.6, 1.03));
    const first = arc[0]!;
    const last = arc[arc.length - 1]!;
    const lower: Pt[] = Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      return [last[0] + (first[0] - last[0]) * t, last[1] + (first[1] - last[1]) * t - Math.sin(t * Math.PI) * 0.2] as Pt;
    });
    for (let i = 1; i < 5; i++) icicle(ctx, lower[i]![0], lower[i]![1] + 0.05, 0.13 + r() * 0.16, 0.034 + r() * 0.014, lw);
    ctx.beginPath();
    ctx.moveTo(first[0], first[1]);
    for (const [x, y] of arc) ctx.lineTo(x, y - 0.015);
    let [px, py] = last;
    for (let i = 1; i < lower.length; i++) {
      const [x, y] = lower[i]!;
      ctx.quadraticCurveTo((px + x) / 2, (py + y) / 2 + 0.17 + r() * 0.07, x, y);
      px = x;
      py = y;
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(-0.45, -0.95, 0.35, -0.2);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.55, '#E6F6FF');
    g.addColorStop(1, '#93C6EC');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.85;
    ctx.stroke();
    for (let i = 0; i < 14; i++) glint(ctx, -0.5 + r() * 0.95, -0.82 + r() * 0.3, 0.018 + r() * 0.02, '#7FD0F6', 0.85);
    for (const [deg, len] of [[160, 0.14], [20, 0.17], [30, 0.11]] as const) {
      const [x, y] = rimPoint(geo, deg, 0.98);
      icicle(ctx, x, y, len, 0.036, lw);
    }
    // Snow banked against its foot.
    for (const [x, y, rx, ry] of [[-0.72, 0.0, 0.2, 0.09], [-0.45, 0.03, 0.14, 0.065], [0.68, 0.0, 0.19, 0.1], [0.9, 0.035, 0.1, 0.05]] as const) {
      ctx.beginPath();
      ctx.ellipse(x, FLOOR + y, rx, ry, 0, Math.PI * 0.9, Math.PI * 2.1);
      ctx.quadraticCurveTo(x, FLOOR + y + ry * 0.7, x - rx * 0.95, FLOOR + y + ry * 0.3);
      ctx.fillStyle = '#EAF8FF';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw * 0.7;
      ctx.stroke();
      glint(ctx, x - rx * 0.3, FLOOR + y - ry * 0.35, 0.045, '#8FD8F8', 1);
    }
  },
};

// ---------- 6 Obsidian Magma ----------
const obsidian: TierLook = {
  rock: { cells: 10, rough: 1.0, facet: 0.96, bevel: 1.25 },
  rim: '#E4D2FF',
  bounce: '#FF6A14',
  back(ctx, geo, _r, lw) {
    // Glass horns, black as night with a hot edge.
    for (const [deg, len, w] of [[-146, 0.36, 0.11], [-116, 0.3, 0.09], [-56, 0.42, 0.12], [-26, 0.3, 0.1], [-168, 0.24, 0.09]] as const) {
      const [x, y] = rimPoint(geo, deg, 0.84);
      shard(ctx, x, y, (deg * Math.PI) / 180 + Math.PI / 2, len, w, '#241A36', '#7C69A8', lw * 0.85);
    }
  },
  face(ctx, _geo, r) {
    // Conchoidal ripples.
    for (const [cx, cy, start, end, rad] of [[-0.95, -0.15, -0.5, 1.0, 0.4], [0.95, -0.55, 1.7, 3.2, 0.4], [0.3, 1.0, 3.5, 5.6, 0.5]] as const) {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, rad + i * 0.11, start, end);
        ctx.strokeStyle = i % 2 ? 'rgba(196,176,240,0.36)' : 'rgba(196,176,240,0.2)';
        ctx.lineWidth = 0.028 - i * 0.004;
        ctx.stroke();
      }
    }
    fillPoly(ctx, [[-0.62, -0.3], [-0.24, -0.74], [-0.36, -0.42], [-0.64, 0.0]], 'rgba(240,232,255,0.7)');
    fillPoly(ctx, [[-0.66, 0.06], [-0.6, -0.04], [-0.56, 0.14]], 'rgba(240,232,255,0.55)');
    fillPoly(ctx, [[0.36, -0.6], [0.62, -0.44], [0.7, -0.1], [0.52, -0.34]], 'rgba(214,198,255,0.45)');
    // Molten fissures.
    for (const v of obsidianCracks(r)) fissure(ctx, v, '#FF4A08', '#FF7414', '#FFE884', 0.038);
    glow(ctx, 0, 0.86, 0.8, [255, 96, 10], 0.75);
    speckle(ctx, r, 40, ['rgba(255,150,50,0.9)', 'rgba(220,206,255,0.6)'], 0.004, 0.015);
  },
  front(ctx, _geo, r, lw) {
    // Molten drips pooling underneath.
    for (const [x, rx, ry] of [[-0.4, 0.27, 0.055], [0.16, 0.2, 0.07], [0.55, 0.19, 0.045]] as const) {
      glow(ctx, x, FLOOR + 0.02, rx * 1.5, [255, 110, 10], 0.8, ry * 2.4);
      ctx.beginPath();
      ctx.moveTo(x - rx, FLOOR + 0.035);
      ctx.bezierCurveTo(x - rx * 0.6, FLOOR - ry, x - rx * 0.1, FLOOR, x + rx * 0.15, FLOOR - ry * 0.8);
      ctx.bezierCurveTo(x + rx * 0.7, FLOOR - ry * 0.7, x + rx * 0.5, FLOOR + 0.02, x + rx, FLOOR + 0.035);
      ctx.bezierCurveTo(x + rx * 0.5, FLOOR + ry * 1.5, x - rx * 0.6, FLOOR + ry * 1.3, x - rx, FLOOR + 0.035);
      ctx.fillStyle = '#FF5A0A';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw * 0.7;
      ctx.stroke();
      strokeLine(ctx, [[x - rx * 0.55, FLOOR + 0.035], [x - rx * 0.05, FLOOR + 0.02], [x + rx * 0.5, FLOOR + 0.04]], '#FFD84A', 0.024);
    }
    lump(ctx, r, -0.72, FLOOR - 0.02, 0.13, 0.08, ['#6A5890', '#2C2140', '#100A1C'], lw);
    lump(ctx, r, 0.76, FLOOR - 0.01, 0.1, 0.065, ['#6A5890', '#2C2140', '#100A1C'], lw);
  },
};

/** The magma network, shared with the pulsing overlay so both line up. */
export function obsidianCracks(r: () => number): Pt[][] {
  return [
    wander(r, -0.9, 0.44, -0.34, 6, 0.16, 1.0),
    wander(r, -0.3, 0.26, 1.25, 4, 0.15, 0.9),
    wander(r, 0.1, 0.84, -1.3, 6, 0.16, 1.05),
    wander(r, 0.92, 0.2, 3.5, 4, 0.16, 1.0),
    wander(r, 0.2, 0.16, -0.7, 4, 0.14, 0.9),
  ];
}

// ---------- 7 Gilded Royal ----------
function jewel(ctx: Ctx, x: number, y: number, s: number, color: string, pale: string, lw: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, s * 1.5, s * 1.5, 0, 0, TAU);
  ctx.fillStyle = '#FFC52E';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.7;
  ctx.stroke();
  const d: Pt[] = [[x, y - s * 1.12], [x + s, y], [x, y + s * 1.12], [x - s, y]];
  fillPoly(ctx, d, color);
  fillPoly(ctx, [d[0]!, d[1]!, [x, y]], mix(color, pale, 0.4));
  fillPoly(ctx, [d[3]!, d[0]!, [x, y]], pale);
  fillPoly(ctx, [d[1]!, d[2]!, [x, y]], mix(color, '#1C0A34', 0.4));
  ctx.beginPath();
  tracePoly(ctx, d);
  ctx.lineWidth = lw * 0.55;
  ctx.stroke();
  glint(ctx, x - s * 0.3, y - s * 0.34, s * 0.75, '#FFFFFF', 1);
}

function goldFill(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#FFF6B8');
  g.addColorStop(0.35, '#FFC52E');
  g.addColorStop(0.62, '#D98A0A');
  g.addColorStop(0.8, '#FFD84A');
  g.addColorStop(1, '#8A4B0A');
  return g;
}

const royal: TierLook = {
  rock: { cells: 16, rough: 0.3, facet: 0.8, bevel: 0.85 },
  rim: '#FFF2C4',
  bounce: '#FFB020',
  face(ctx, _geo, r) {
    for (let i = 0; i < 12; i++) {
      const v = wander(r, -1.2 + r() * 1.5, -0.9 + r() * 1.7, -0.55 + (r() - 0.5) * 0.7, 6, 0.22, 0.6);
      strokeFlow(ctx, v, 'rgba(240,228,210,0.12)', 0.13);
      strokeFlow(ctx, v, 'rgba(250,242,228,0.45)', 0.015);
    }
    const main = [
      wander(r, -1.05, 0.14, -0.2, 9, 0.24, 0.6),
      wander(r, -0.55, -0.95, 0.9, 8, 0.22, 0.65),
      wander(r, -0.1, 0.95, -0.85, 7, 0.2, 0.6),
    ];
    main.forEach((v, i) => {
      metalVein(ctx, v, i === 0 ? 0.052 : 0.03);
      const at = v[3]!;
      metalVein(ctx, wander(r, at[0], at[1], i === 0 ? 1.5 : -0.2, 4, 0.12, 0.7), 0.014);
    });
    speckle(ctx, r, 90, ['#FFD84A', '#FFF2A8', '#C98A12'], 0.004, 0.018);
  },
  front(ctx, geo, _r, lw) {
    // Jewelled belt cradle holding the stone.
    const belt = (dy: number): void => {
      ctx.beginPath();
      ctx.moveTo(-0.82, 0.48 + dy);
      ctx.quadraticCurveTo(0, 0.68 + dy, 0.82, 0.48 + dy);
    };
    ctx.save();
    ctx.beginPath();
    tracePath(ctx, geo);
    ctx.clip();
    for (const [dy, col, w] of [[0.015, INK, 0.17], [0, '#D98A0A', 0.13], [-0.016, '#FFC52E', 0.08], [-0.036, '#FFF6B8', 0.022]] as const) {
      belt(dy);
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.stroke();
    }
    ctx.restore();
    jewel(ctx, 0, 0.575, 0.075, '#D81E48', '#FF9AB0', lw);
    jewel(ctx, -0.46, 0.53, 0.046, '#1F9E66', '#9CF5C4', lw);
    jewel(ctx, 0.46, 0.53, 0.046, '#1F9E66', '#9CF5C4', lw);
    // Claw feet.
    for (const x of [-0.6, 0, 0.6]) {
      const pts: Pt[] = [[x - 0.13, FLOOR + 0.07], [x - 0.07, FLOOR - 0.12], [x + 0.07, FLOOR - 0.12], [x + 0.13, FLOOR + 0.07]];
      fillPoly(ctx, pts, goldFill(ctx, x - 0.13, FLOOR - 0.12, x + 0.13, FLOOR + 0.07));
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw * 0.8;
      ctx.stroke();
    }
    // A crown set on top.
    const [, ty] = rimPoint(geo, -90);
    const y = ty + 0.1;
    ctx.beginPath();
    ctx.moveTo(-0.34, y + 0.07);
    ctx.lineTo(-0.44, y - 0.25);
    ctx.lineTo(-0.22, y - 0.11);
    ctx.lineTo(-0.13, y - 0.32);
    ctx.lineTo(0, y - 0.15);
    ctx.lineTo(0.13, y - 0.32);
    ctx.lineTo(0.22, y - 0.11);
    ctx.lineTo(0.44, y - 0.25);
    ctx.lineTo(0.34, y + 0.07);
    ctx.quadraticCurveTo(0, y - 0.02, -0.34, y + 0.07);
    ctx.closePath();
    ctx.fillStyle = goldFill(ctx, -0.4, y - 0.3, 0.45, y + 0.1);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw * 0.9;
    ctx.stroke();
    strokeFlow(ctx, [[-0.32, y + 0.022], [0, y - 0.048], [0.32, y + 0.022]], '#FFF6B8', 0.022);
    for (const [x, py] of [[-0.44, -0.25], [-0.13, -0.32], [0.13, -0.32], [0.44, -0.25]] as const) {
      ctx.beginPath();
      ctx.arc(x, y + py, 0.042, 0, TAU);
      ctx.fillStyle = '#FFE27A';
      ctx.fill();
      ctx.lineWidth = lw * 0.6;
      ctx.stroke();
    }
    jewel(ctx, 0, y - 0.075, 0.048, '#2547D0', '#A8C0FF', lw);
  },
};

// ---------- 8 Cosmic Meteor ----------
function planetRing(ctx: Ctx, near: boolean, lw: number): void {
  ctx.save();
  ctx.translate(0, -0.02);
  ctx.rotate(-0.24);
  const a0 = near ? 0.02 : Math.PI + 0.02;
  const a1 = near ? Math.PI - 0.02 : TAU - 0.02;
  const band = (rx: number, ry: number, col: string | CanvasGradient, w: number): void => {
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  const g = ctx.createLinearGradient(-1.3, 0, 1.3, 0);
  g.addColorStop(0, '#5FF0FF');
  g.addColorStop(0.5, '#FFF0FF');
  g.addColorStop(1, '#C36BFF');
  band(1.19, 0.34, 'rgba(180,120,255,0.25)', 0.19);
  band(1.19, 0.34, INK, 0.085 + lw);
  band(1.19, 0.34, g, 0.085);
  band(1.21, 0.352, 'rgba(255,255,255,0.85)', 0.016);
  band(1.07, 0.29, 'rgba(160,220,255,0.6)', 0.02);
  ctx.restore();
}

const meteor: TierLook = {
  rock: { cells: 17, rough: 0.8, facet: 0.88, bevel: 0.9 },
  rim: '#D9F4FF',
  bounce: '#FF5CD6',
  back(ctx, _geo, _r, lw) {
    planetRing(ctx, false, lw);
  },
  face(ctx, _geo, r) {
    glow(ctx, -0.34, -0.36, 0.72, [200, 90, 255], 0.7);
    glow(ctx, 0.46, 0.18, 0.62, [30, 200, 255], 0.55);
    glow(ctx, -0.16, 0.36, 0.48, [255, 80, 190], 0.45);
    for (const [x, y, s] of [[0.34, -0.48, 0.17], [-0.46, 0.1, 0.15], [0.3, 0.24, 0.1], [-0.08, -0.64, 0.075], [0.64, -0.08, 0.07]] as const) {
      ctx.fillStyle = 'rgba(10,4,36,0.75)';
      ctx.beginPath();
      ctx.ellipse(x, y, s, s * 0.82, -0.3, 0, TAU);
      ctx.fill();
      glow(ctx, x + s * 0.14, y + s * 0.2, s * 0.85, [150, 90, 255], 0.9);
      ctx.strokeStyle = 'rgba(222,208,255,0.9)';
      ctx.lineWidth = s * 0.18;
      ctx.beginPath();
      ctx.ellipse(x, y + s * 0.05, s * 1.04, s * 0.86, -0.3, 0.1, 2.6);
      ctx.stroke();
    }
    fissure(ctx, wander(r, -0.9, 0.42, -0.24, 8, 0.19, 0.9), '#C040FF', '#7BE8FF', '#FFFFFF', 0.022);
    fissure(ctx, wander(r, 0.05, 0.76, -1.15, 5, 0.17, 0.9), '#FF40C0', '#FF9AE6', '#FFFFFF', 0.016);
    speckle(ctx, r, 130, ['#FFFFFF', 'rgba(150,235,255,0.95)', 'rgba(255,160,235,0.9)', 'rgba(255,240,170,0.95)'], 0.003, 0.015);
    for (let i = 0; i < 5; i++) glint(ctx, (r() - 0.5) * 1.3, (r() - 0.55) * 1.2, 0.035 + r() * 0.045, i % 2 ? '#C9F6FF' : '#FFFFFF', 0.95);
  },
  front(ctx, _geo, _r, lw) {
    planetRing(ctx, true, lw);
    glint(ctx, -1.02, 0.34, 0.14, '#FFFFFF', 1);
  },
};

export const LOOKS: Record<Silhouette, TierLook> = {
  pebble, cobble, sandstone, slate, frost, obsidian, royal, meteor,
};
