/**
 * Far wall and wainscot of each era (static layer). Deliberately low in contrast: the wall
 * recedes so the window, shelf and geode read first.
 */
import {
  type Ctx, type Geo, ao, circle, ink, leaf, metal, oval, poly, rgba, rng, rr, slab, sparkle, stud, tone,
  vGrad, wood,
} from './bgPaint';
import { ERA_PALETTES } from './palettes';

function fillWall(ctx: Ctx, g: Geo, era: number): void {
  const [base, dark, light] = ERA_PALETTES[era]!.wall;
  ctx.fillStyle = vGrad(ctx, 0, g.backY, [[0, dark], [0.45, base], [0.78, light], [1, base]]);
  ctx.fillRect(0, 0, g.W, g.backY);
}

/** Vertical boards with soft seams. */
function crateWall(ctx: Ctx, g: Geo): void {
  const [base] = ERA_PALETTES[0]!.wall;
  const rand = rng(11);
  const bw = 58 * g.s;
  // Boards are centred on the geode so the two seams beside it mirror each other.
  const first = g.cx - Math.ceil(g.cx / bw + 0.5) * bw;
  for (let x = first, i = 0; x < g.W; x += bw, i++) {
    wood(ctx, x, 0, bw, g.backY, {
      base: tone(base, (rand() - 0.5) * 0.13), dark: '#23130d', light: '#9b7555', seed: 100 + i,
      vertical: true, knots: i % 3 === 0 ? 1 : 0, grain: 0.62,
    });
    ctx.fillStyle = 'rgba(14,6,8,0.62)';
    ctx.fillRect(x - 1.5, 0, 3, g.backY);
    ctx.fillStyle = 'rgba(255,214,170,0.1)';
    ctx.fillRect(x + 1.5, 0, 1.4, g.backY);
  }
}

/** Trowelled lime plaster. */
function plasterWall(ctx: Ctx, g: Geo): void {
  fillWall(ctx, g, 1);
  const rand = rng(21);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rgba(rand() < 0.55 ? '#ffeac4' : '#7d5232', 0.035 + rand() * 0.05);
    oval(ctx, rand() * g.W, rand() * g.backY, 14 + rand() * 48, 6 + rand() * 16, rand() - 0.5);
    ctx.fill();
  }
}

/** Painted tongue-and-groove in hunter green. */
function greenWall(ctx: Ctx, g: Geo): void {
  fillWall(ctx, g, 2);
  const step = 26 * g.s;
  for (let x = g.cx % step; x < g.W; x += step) {
    ctx.fillStyle = 'rgba(6,18,14,0.3)';
    ctx.fillRect(x - 1, 0, 2, g.backY);
    ctx.fillStyle = 'rgba(200,240,215,0.08)';
    ctx.fillRect(x + 1, 0, 1.3, g.backY);
  }
}

/** Quiet damask. */
function damaskWall(ctx: Ctx, g: Geo): void {
  fillWall(ctx, g, 3);
  const stepX = 52 * g.s;
  const stepY = 66 * g.s;
  for (let row = 0, y = 0; y < g.backY + stepY; row++, y += stepY / 2) {
    for (let x = (g.cx % stepX) + (row % 2) * stepX * 0.5 - stepX; x < g.W + stepX; x += stepX) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(g.s, g.s);
      ctx.fillStyle = 'rgba(130,225,220,0.085)';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.bezierCurveTo(5, -9, 15, -7, 8, 1);
      ctx.bezierCurveTo(14, 5, 5, 9, 0, 18);
      ctx.bezierCurveTo(-5, 9, -14, 5, -8, 1);
      ctx.bezierCurveTo(-15, -7, -5, -9, 0, -18);
      ctx.fill();
      circle(ctx, 0, -1, 2.4);
      ctx.fillStyle = 'rgba(244,205,110,0.22)';
      ctx.fill();
      ctx.restore();
    }
  }
}

/** Glasshouse: open sky, hazy garden beyond and thin white glazing bars. */
function glassWall(ctx: Ctx, g: Geo): void {
  const s = g.s;
  ctx.fillStyle = vGrad(ctx, 0, g.backY, [[0, '#3f88ae'], [0.4, '#7fc0d0'], [0.72, '#c4e6da'], [1, '#eee9ca']]);
  ctx.fillRect(0, 0, g.W, g.backY);
  const rand = rng(61);
  for (let i = 0; i < 5; i++) {
    const cx = rand() * g.W;
    const cy = g.top + 20 * s + rand() * (g.backY - g.top) * 0.3;
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    for (let k = 0; k < 4; k++) {
      oval(ctx, cx + (k - 1.5) * 16 * s, cy + (k % 2) * 4, (16 + rand() * 8) * s, (8 + rand() * 5) * s);
      ctx.fill();
    }
  }
  // Soft, out-of-focus garden.
  const layers: Array<[number, string, number]> = [
    [g.backY - 104 * s, '#9fcfae', 25], [g.backY - 70 * s, '#72b38a', 22], [g.backY - 42 * s, '#4f936c', 19],
  ];
  for (const [y, color, rad] of layers) {
    ctx.fillStyle = color;
    for (let x = -10; x < g.W + 20; x += rad * s * 0.95) {
      circle(ctx, x, y + (rand() - 0.5) * 22 * s, rad * s * (0.7 + rand() * 0.6));
      ctx.fill();
    }
    ctx.fillRect(0, y + 6 * s, g.W, g.backY - y);
    for (let i = 0; i < 26; i++) {
      leaf(ctx, rand() * g.W, y + rand() * 26 * s - 8 * s, (6 + rand() * 8) * s, rand() * 6.28,
        rgba(rand() < 0.5 ? '#d5f0ac' : '#356f52', 0.45), 0);
    }
  }
  // Haze pushes the garden back.
  ctx.fillStyle = 'rgba(214,240,232,0.2)';
  ctx.fillRect(0, 0, g.W, g.backY);
  // Glazing bars: an arch with ribs over straight mullions.
  const top = g.top + 4 * s;
  const rx = g.W * 0.56;
  const spring = top + Math.min(g.W * 0.3, (g.backY - top) * 0.45);
  const bar = (path: () => void, w: number): void => {
    path();
    ink(ctx, w + 2, 'rgba(40,66,66,0.3)');
    path();
    ink(ctx, w, 'rgba(236,232,214,0.8)');
  };
  for (const k of [-0.34, -0.16, 0.16, 0.34]) {
    bar(() => { ctx.beginPath(); ctx.moveTo(g.cx + g.W * k, spring); ctx.lineTo(g.cx + g.W * k, g.backY); }, 3.2 * s);
  }
  bar(() => { ctx.beginPath(); ctx.ellipse(g.cx, spring, rx, spring - top, 0, Math.PI, 0); }, 5 * s);
  bar(() => { ctx.beginPath(); ctx.ellipse(g.cx, spring, rx * 0.55, (spring - top) * 0.55, 0, Math.PI, 0); }, 3 * s);
  for (let i = 1; i < 8; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    bar(() => {
      ctx.beginPath();
      ctx.moveTo(g.cx + Math.cos(a) * rx * 0.55, spring + Math.sin(a) * (spring - top) * 0.55);
      ctx.lineTo(g.cx + Math.cos(a) * rx, spring + Math.sin(a) * (spring - top));
    }, 2.4 * s);
  }
  bar(() => { ctx.beginPath(); ctx.moveTo(-5, spring); ctx.lineTo(g.W + 5, spring); }, 4 * s);
}

/** Polished indigo stone with gilded pilaster lines and a star dusting. */
function hallWall(ctx: Ctx, g: Geo): void {
  fillWall(ctx, g, 5);
  const rand = rng(71);
  for (let i = 0; i < 20; i++) {
    let x = rand() * g.W;
    let y = rand() * g.backY;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (rand() - 0.3) * 32;
      y += (rand() - 0.2) * 32;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(rand() < 0.3 ? '#ffdca0' : '#bfb0ff', 0.07 + rand() * 0.1);
    ctx.lineWidth = 0.6 + rand() * 1.3;
    ctx.stroke();
  }
  // Tall blind arches, mirrored around the geode.
  const w = 84 * g.s;
  const top = g.shelf.y + 4 * g.s;
  for (const k of [-1, 0, 1]) {
    const x = g.cx + k * (w + 14 * g.s) - w / 2;
    const h = g.wainY - top;
    if (h < 30) break;
    ctx.beginPath();
    ctx.moveTo(x, g.wainY);
    ctx.lineTo(x, top + w * 0.42);
    ctx.quadraticCurveTo(x + w * 0.04, top + w * 0.04, x + w / 2, top - w * 0.1);
    ctx.quadraticCurveTo(x + w * 0.96, top + w * 0.04, x + w, top + w * 0.42);
    ctx.lineTo(x + w, g.wainY);
    ctx.fillStyle = vGrad(ctx, top, g.wainY, [[0, 'rgba(8,3,32,0.55)'], [1, 'rgba(8,3,32,0.15)']]);
    ctx.fill();
    ink(ctx, 3.4 * g.s, 'rgba(10,6,34,0.8)');
    ink(ctx, 1.4 * g.s, 'rgba(240,194,90,0.6)');
  }
  for (let i = 0; i < 30; i++) {
    sparkle(ctx, rand() * g.W, g.top + rand() * (g.wainY - g.top), 1 + rand() * 2.2,
      `rgba(225,220,255,${0.25 + rand() * 0.45})`);
  }
}

const WALLS = [crateWall, plasterWall, greenWall, damaskWall, glassWall, hallWall];

/** Evenly spaced panels, mirrored around the geode. */
function panels(g: Geo, pw: number, paintOne: (x: number, w: number) => void): void {
  const n = Math.ceil(g.W / 2 / pw) + 1;
  for (let i = -n; i < n; i++) paintOne(g.cx + i * pw + 4 * g.s, pw - 8 * g.s);
}

function wainscot(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const y = g.wainY;
  const h = g.backY - y;
  if (h < 8) return;
  const [base, dark, light] = ERA_PALETTES[era]!.frame;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  ao(ctx, 0, y - 12 * s, g.W, 12 * s, 'bottom', 0.3);
  const rail = 8 * s;
  if (era === 0) {
    // Two horizontal crate boards, nailed.
    for (let i = 0; i < 2; i++) {
      const by = y + (h / 2) * i;
      wood(ctx, 0, by, g.W, h / 2, {
        base: tone(base, i ? -0.06 : 0.04), dark, light, seed: 130 + i, knots: 2, grain: 0.75,
      });
      ctx.fillStyle = 'rgba(15,6,6,0.75)';
      ctx.fillRect(0, by - 1, g.W, 2.6);
      ctx.fillStyle = rgba(light, 0.45);
      ctx.fillRect(0, by + 1.6, g.W, 1.2);
      for (let x = g.cx - g.r * 1.55; x < g.W; x += g.r * 3.1) {
        for (const dx of [-5, 5]) stud(ctx, x + dx * s, by + h / 4, 2.3 * s, '#3f3a37', '#a09890', 1.1);
      }
    }
  } else if (era === 4) {
    // Low white garden wall with a stone cap.
    ctx.fillStyle = vGrad(ctx, y, g.backY, [[0, '#efe6cd'], [1, '#bfb092']]);
    ctx.fillRect(0, y, g.W, h);
    const bw = 40 * s;
    const bh = h / 3;
    ctx.strokeStyle = 'rgba(105,88,58,0.38)';
    ctx.lineWidth = 1.3;
    for (let row = 0; row < 3; row++) {
      ctx.beginPath();
      ctx.moveTo(0, y + row * bh);
      ctx.lineTo(g.W, y + row * bh);
      for (let x = (g.cx % bw) + (row % 2) * bw * 0.5 - bw; x < g.W; x += bw) {
        ctx.moveTo(x, y + row * bh);
        ctx.lineTo(x, y + (row + 1) * bh);
      }
      ctx.stroke();
    }
    slab(ctx, -5, y - 3 * s, g.W + 10, rail + 2 * s, 2, '#f4eedb', 2);
  } else {
    wood(ctx, 0, y, g.W, h, {
      base: era === 5 ? '#211850' : base, dark, light: era === 5 ? '#4a3a96' : light,
      seed: 140 + era, knots: 0, grain: era === 5 ? 0.35 : 0.7,
    });
    const py = y + rail + 5 * s;
    const ph = g.backY - py - 5 * s;
    if (ph > 8) {
      panels(g, (era === 2 ? 96 : 72) * s, (x, w) => {
        rr(ctx, x, py, w, ph, 4 * s);
        ctx.fillStyle = vGrad(ctx, py, py + ph, [[0, 'rgba(10,4,12,0.34)'], [1, 'rgba(255,225,190,0.07)']]);
        ctx.fill();
        ink(ctx, 2.6, 'rgba(14,6,14,0.75)');
        if (era === 3 || era === 5) {
          rr(ctx, x + 4 * s, py + 4 * s, w - 8 * s, ph - 8 * s, 3 * s);
          ink(ctx, 1.3 * s, rgba(t, 0.85));
          if (era === 5) {
            const mx = x + w / 2;
            const my = py + ph / 2;
            const k = Math.min(7 * s, ph * 0.3);
            poly(ctx, [[mx, my - k], [mx + k * 0.7, my], [mx, my + k], [mx - k * 0.7, my]]);
            ctx.fillStyle = t;
            ctx.fill();
          }
        } else {
          ctx.fillStyle = 'rgba(255,235,205,0.16)';
          ctx.fillRect(x + 3, py + ph - 2.4, w - 6, 1.3);
        }
      });
    }
    if (era === 1) {
      slab(ctx, -5, y - 2 * s, g.W + 10, rail, 2, light, 2);
    } else {
      // Metal picture rail.
      ctx.fillStyle = metal(ctx, 0, g.W, t, hi);
      ctx.fillRect(0, y - 1 * s, g.W, rail * 0.75);
      rr(ctx, -5, y - 1 * s, g.W + 10, rail * 0.75, 1);
      ink(ctx, 1.8);
      if (era === 2) {
        for (let x = g.cx % (48 * s); x < g.W; x += 48 * s) stud(ctx, x, y + 2 * s, 2.3 * s, '#8a5d18', '#ffe39a', 1);
      }
    }
  }
  ao(ctx, 0, g.backY - 16 * s, g.W, 16 * s, 'bottom', 0.55);
}

export function paintWall(ctx: Ctx, g: Geo, era: number): void {
  WALLS[era]!(ctx, g);
  // Height falls into shadow, so the eye settles on the lit middle.
  if (era !== 4) ao(ctx, 0, 0, g.W, Math.max(40, g.shelf.y - 20 * g.s), 'top', 0.4);
  wainscot(ctx, g, era);
  ctx.fillStyle = '#1E1B2E';
  ctx.fillRect(0, g.backY - 1.5, g.W, 3);
}
