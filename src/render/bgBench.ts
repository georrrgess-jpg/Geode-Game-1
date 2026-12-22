/**
 * The workbench (static layer): the same plane in every era. A surface in light perspective with
 * a work mat under the geode, a bevelled front edge, a plain apron behind the sweep meter and a
 * tidy bank of drawers below.
 */
import {
  type Ctx, type Geo, ao, circle, clamp, crystal, glow, ink, leaf, metal, oval, poly, paint, rgba, rng, rr, shadow,
  slab, sparkle, stud, tone, vGrad, wood,
} from './bgPaint';
import { at, jewel, loupe, pot } from './bgProps';
import { ERA_PALETTES } from './palettes';

/** x of a line that converges on the vanishing point, given its x on the back edge. */
function persp(g: Geo, backX: number, y: number): number {
  const vpY = g.backY - (g.frontY - g.backY) * 2.2;
  return g.cx + (backX - g.cx) * ((y - vpY) / (g.backY - vpY));
}

function benchTop(ctx: Ctx, g: Geo, era: number): void {
  const [base, dark, light] = ERA_PALETTES[era]!.bench;
  const depth = g.frontY - g.backY;
  const s = g.s;
  if (era >= 4) {
    ctx.fillStyle = vGrad(ctx, g.backY, g.frontY, [[0, tone(base, -0.18)], [0.5, base], [1, tone(base, 0.1)]]);
    ctx.fillRect(0, g.backY, g.W, depth);
    const rand = rng(300 + era);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, g.backY, g.W, depth);
    ctx.clip();
    for (let i = 0; i < 12; i++) {
      let x = rand() * g.W;
      let y = g.backY + rand() * depth;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += 10 + rand() * 24;
        y += (rand() - 0.5) * 16;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgba(rand() < 0.5 ? dark : light, 0.2 + rand() * 0.35);
      ctx.lineWidth = 0.5 + rand() * 1.6;
      ctx.stroke();
    }
    ctx.restore();
  } else {
    const cuts = [0, 0.3, 0.64, 1];
    for (let i = 0; i < 3; i++) {
      const y0 = g.backY + depth * cuts[i]!;
      const y1 = g.backY + depth * cuts[i + 1]!;
      wood(ctx, 0, y0, g.W, y1 - y0, {
        base: tone(base, [-0.06, 0.02, -0.01][i]!), dark, light, seed: 200 + era * 10 + i,
        knots: era === 0 ? 2 : 0, grain: era === 3 ? 0.55 : 0.72,
      });
      if (i > 0) {
        ctx.fillStyle = rgba(dark, era === 0 ? 0.9 : 0.55);
        ctx.fillRect(0, y0 - 1, g.W, era === 0 ? 2.6 * s : 1.5);
        ctx.fillStyle = rgba(light, 0.45);
        ctx.fillRect(0, y0 + (era === 0 ? 2.6 * s - 1 : 0.7), g.W, 1.1);
      }
    }
  }
  // Joints run toward one vanishing point, mirrored about the geode.
  for (const d of [-1, 1]) {
    const bx = g.cx + d * g.r * 1.5;
    ctx.beginPath();
    ctx.moveTo(bx, g.backY);
    ctx.lineTo(persp(g, bx, g.frontY), g.frontY);
    ink(ctx, 1.5, rgba(dark, 0.7));
  }
  ao(ctx, 0, g.backY, g.W, depth * 0.55, 'top', 0.55);
  // Key light: a patch from the window falling across the surface.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, g.backY, g.W, depth);
  ctx.clip();
  ctx.translate(g.cx - g.r * 0.75, g.benchY - g.r * 0.08);
  ctx.scale(1, 0.3);
  glow(ctx, 0, 0, g.r * 1.9, '255,236,192', era >= 4 ? 0.26 : 0.32);
  ctx.restore();
  ctx.fillStyle = '#1E1B2E';
  ctx.fillRect(0, g.backY - 1.5, g.W, 3);
  ctx.fillStyle = rgba(light, 0.55);
  ctx.fillRect(0, g.backY + 1.8, g.W, 1.3);
}

/** Outline of the work mat, pulled in by `k` px. */
function matPath(ctx: Ctx, g: Geo, k: number): void {
  const { cx, half, y0, y1 } = g.mat;
  const back = half * 0.9 - k;
  const front = half - k;
  const a = y0 + k * 0.5;
  const b = y1 - k * 0.5;
  const c = 9 * g.s;
  ctx.beginPath();
  ctx.moveTo(cx - back + c, a);
  ctx.lineTo(cx + back - c, a);
  ctx.quadraticCurveTo(cx + back, a, cx + back + (front - back) * 0.2, a + c * 0.6);
  ctx.lineTo(cx + front - (front - back) * 0.16, b - c * 0.6);
  ctx.quadraticCurveTo(cx + front, b, cx + front - c, b);
  ctx.lineTo(cx - front + c, b);
  ctx.quadraticCurveTo(cx - front, b, cx - front + (front - back) * 0.16, b - c * 0.6);
  ctx.lineTo(cx - back - (front - back) * 0.2, a + c * 0.6);
  ctx.quadraticCurveTo(cx - back, a, cx - back + c, a);
  ctx.closePath();
}

/** The same mat in every era, in ever finer material. */
function workMat(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const [field, border] = ERA_PALETTES[era]!.mat;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  const { cx, half, y0, y1 } = g.mat;
  if (y1 - y0 < 14) return;
  ctx.save();
  ctx.translate(3 * s, 4 * s);
  matPath(ctx, g, 0);
  ctx.fillStyle = 'rgba(14,5,12,0.4)';
  ctx.fill();
  ctx.restore();
  matPath(ctx, g, 0);
  paint(ctx, vGrad(ctx, y0, y1, [[0, tone(field, -0.3)], [0.55, field], [1, tone(field, 0.08)]]), 2.4);
  ctx.save();
  matPath(ctx, g, 2);
  ctx.clip();
  if (era === 0) {
    // Burlap weave.
    ctx.lineWidth = 1;
    for (let x = cx - half; x < cx + half; x += 4.5 * s) {
      ctx.fillStyle = 'rgba(40,24,12,0.14)';
      ctx.fillRect(x, y0, 1.4, y1 - y0);
    }
    for (let y = y0; y < y1; y += 4 * s) {
      ctx.fillStyle = 'rgba(255,235,200,0.1)';
      ctx.fillRect(cx - half, y, half * 2, 1.2);
    }
  } else if (era === 2) {
    // Measuring grid.
    ctx.strokeStyle = 'rgba(205,240,220,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -6; i <= 6; i++) {
      ctx.moveTo(cx + i * half * 0.15, y0);
      ctx.lineTo(cx + i * half * 0.172, y1);
    }
    for (let y = y0 + 9 * s; y < y1; y += 11 * s) {
      ctx.moveTo(cx - half, y);
      ctx.lineTo(cx + half, y);
    }
    ctx.stroke();
  }
  // Lit side and shaded side.
  ctx.translate(cx - half * 0.35, (y0 + y1) / 2);
  ctx.scale(1, 0.32);
  glow(ctx, 0, 0, half, '255,238,210', 0.22);
  ctx.restore();

  if (era === 0) {
    matPath(ctx, g, 6 * s);
    ctx.setLineDash([5 * s, 4 * s]);
    ink(ctx, 1.4, rgba(border, 0.9));
    ctx.setLineDash([]);
    // Frayed front corners.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + d * (half - 8 * s - i * 5 * s), y1 - 1);
        ctx.lineTo(cx + d * (half - 7 * s - i * 5 * s), y1 + (3 + (i % 2) * 3) * s);
        ink(ctx, 1.4, border);
      }
    }
    return;
  }
  matPath(ctx, g, 4.5 * s);
  ink(ctx, era >= 3 ? 2.6 * s : 1.8 * s, era === 1 ? tone(field, -0.35) : border);
  matPath(ctx, g, 9 * s);
  if (era === 1) {
    ctx.setLineDash([4 * s, 3.5 * s]);
    ink(ctx, 1.3, border);
    ctx.setLineDash([]);
  } else if (era === 3) {
    ink(ctx, 3 * s, '#12706a');
    matPath(ctx, g, 13 * s);
    ink(ctx, 1.1, 'rgba(255,214,120,0.8)');
  } else if (era === 4) {
    ctx.setLineDash([2 * s, 5 * s]);
    ink(ctx, 3 * s, border);
    ctx.setLineDash([]);
  } else if (era === 5) {
    ink(ctx, 1.2, 'rgba(160,220,255,0.55)');
    // A rune circle that the geode sits in.
    const ry = (y1 - y0) * 0.36;
    const rx = Math.min(half * 0.82, g.r * 1.12);
    const my = (y0 + y1) / 2 + 2 * s;
    oval(ctx, cx, my, rx, ry);
    ink(ctx, 3 * s, 'rgba(120,200,255,0.22)');
    ink(ctx, 1.3 * s, 'rgba(170,230,255,0.9)');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const px = cx + Math.cos(a) * rx * 1.1;
      const py = my + Math.sin(a) * ry * 1.18;
      poly(ctx, [[px - 2.4 * s, py], [px, py - 2 * s], [px + 2.4 * s, py], [px, py + 2 * s]]);
      ctx.fillStyle = 'rgba(190,235,255,0.75)';
      ctx.fill();
    }
  }
  if (era >= 1) {
    for (const [dx, top] of [[-1, true], [1, true], [1, false], [-1, false]] as const) {
      const x = cx + dx * (half * (top ? 0.9 : 1) - 8 * s);
      const y = top ? y0 + 5 * s : y1 - 5 * s;
      stud(ctx, x, y, (era === 1 ? 2.8 : 3.6) * s, era === 1 ? '#8a5d18' : tone(t, -0.35), hi, 1.3);
    }
  }
}

/** Two small groups at the far edges, clear of the geode and of the buddies. */
function edgeProps(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const rx = g.W - 25 * s;
  const ry = g.backY + Math.max(10 * s, (g.frontY - g.backY) * 0.2);
  const lx = 27 * s;
  const ly = g.frontY - 9 * s;
  const rand = rng(400 + era);
  shadow(ctx, rx + 3 * s, ry + 1, 19 * s, 6 * s, 0.45);
  if (era < 3) {
    // A cup of hand tools.
    at(ctx, rx, ry, s, 0, () => {
      for (const [dx, h, a, c] of [[-6, 32, -0.28, '#c24a35'], [1, 38, 0.02, '#2f7d8a'], [7, 30, 0.3, '#c6913a']] as const) {
        ctx.beginPath();
        ctx.moveTo(dx * 0.6, -14);
        ctx.lineTo(dx + Math.sin(a) * 20, -h);
        ink(ctx, 4.6);
        ink(ctx, 2.2, '#c9d3dc');
        ctx.beginPath();
        ctx.moveTo(dx + Math.sin(a) * 12, -h + 9);
        ctx.lineTo(dx + Math.sin(a) * 20, -h);
        ink(ctx, 7.5);
        ink(ctx, 4.8, c);
      }
      const cup = ['#8c8781', '#2f8f86', '#c99436'][era]!;
      slab(ctx, -12, -22, 24, 22, 5, cup, 2.2);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(-8, -17, 2.6, 13);
    });
  } else if (era === 3) {
    at(ctx, rx - 2 * s, ry - 8 * s, s, 0.1, () => loupe(ctx));
  } else if (era === 4) {
    at(ctx, rx, ry, s * 0.95, 0, () => {
      for (let i = 0; i < 7; i++) {
        leaf(ctx, (i - 3) * 1.5, -17, 15 + (i % 3) * 3, -Math.PI / 2 + (i - 3) * 0.36, i % 2 ? '#3f9a54' : '#66bd5c', 1.4);
      }
      pot(ctx, 22, 19, '#c8673f');
      for (const [x, y] of [[-8, -30], [2, -37], [10, -28]] as const) {
        circle(ctx, x, y, 4);
        paint(ctx, '#ffffff', 1.1);
        circle(ctx, x, y, 1.6);
        ctx.fillStyle = '#ffd84a';
        ctx.fill();
      }
    });
  } else {
    at(ctx, rx, ry, s, 0, () => {
      glow(ctx, 0, -16, 34, '150,200,255', 0.4);
      crystal(ctx, -9, -2, 8, 22, -0.45, '#c58bff');
      crystal(ctx, 9, -2, 8, 19, 0.5, '#ff8fd0');
      crystal(ctx, 0, -3, 11, 34, 0.04, '#6fe4ff');
      oval(ctx, 0, -1, 15, 5);
      paint(ctx, '#e0b04c', 1.8);
    });
  }
  // Scraps of the trade, flat on the front corner.
  for (let i = 0; i < 5; i++) {
    const x = lx + (rand() - 0.5) * 34 * s;
    const y = ly + (rand() - 0.5) * 11 * s;
    const k = (2.4 + rand() * 3) * s;
    shadow(ctx, x + 1.5, y + k * 0.6, k * 1.4, k * 0.6, 0.3);
    if (era === 4) {
      leaf(ctx, x, y, k * 3, rand() * 6.28, i % 2 ? '#79c86a' : '#ffb3c6', 1.1);
    } else if (era === 3 || era === 5) {
      at(ctx, x, y - k * 0.4, 1, 0, () => jewel(ctx, k * 1.25, ['#38d6c4', '#ffcf4a', '#e05bd0', '#5fd8ff', '#ff8fd0'][i]!));
    } else if (era === 2) {
      circle(ctx, x, y, k);
      paint(ctx, '#d6a23c', 1.3);
      circle(ctx, x, y, k * 0.36);
      ctx.fillStyle = '#5a3a10';
      ctx.fill();
    } else {
      poly(ctx, [[x - k, y + k * 0.5], [x - k * 0.3, y - k * 0.6], [x + k, y - k * 0.1], [x + k * 0.5, y + k * 0.6]]);
      paint(ctx, era === 0 ? '#8d8078' : '#e2b274', 1.3);
    }
  }
  if (era === 3 || era === 5) sparkle(ctx, lx + 3 * s, ly - 7 * s, 4 * s, '#ffffff');
}

/** Front edge of the bench top. */
function lip(ctx: Ctx, g: Geo, era: number): void {
  const [base, dark, light] = ERA_PALETTES[era]!.bench;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  const s = g.s;
  const y = g.frontY;
  const h = g.lipH;
  if (era >= 4) {
    ctx.fillStyle = vGrad(ctx, y, y + h, [[0, light], [0.35, base], [1, dark]]);
    ctx.fillRect(0, y, g.W, h);
  } else {
    wood(ctx, 0, y, g.W, h, { base: tone(base, -0.08), dark, light, seed: 500 + era, grain: 0.7 });
    ctx.fillStyle = vGrad(ctx, y, y + h, [[0, 'rgba(255,235,200,0.3)'], [0.45, 'rgba(255,235,200,0)'], [1, 'rgba(20,8,16,0.45)']]);
    ctx.fillRect(0, y, g.W, h);
  }
  ctx.fillStyle = '#1E1B2E';
  ctx.fillRect(0, y - 1.2, g.W, 2.2);
  ctx.fillStyle = rgba(light, 0.95);
  ctx.fillRect(0, y + 1.2, g.W, 1.6);
  if (era === 0) {
    // A few honest dents.
    const rand = rng(77);
    for (let x = 16; x < g.W; x += 60 + rand() * 70) {
      const w = (5 + rand() * 7) * s;
      poly(ctx, [[x, y], [x + w * 0.5, y + h * (0.3 + rand() * 0.25)], [x + w, y]]);
      ctx.fillStyle = 'rgba(30,16,10,0.75)';
      ctx.fill();
    }
  } else if (era >= 2 && h > 7) {
    ctx.fillStyle = metal(ctx, 0, g.W, t, hi);
    ctx.fillRect(0, y + h * 0.52, g.W, 3 * s);
  }
  ctx.fillStyle = '#1E1B2E';
  ctx.fillRect(0, y + h - 1.2, g.W, 2.6);
}

/** One drawer front with its era's hardware. */
function drawer(ctx: Ctx, g: Geo, era: number, x: number, y: number, w: number, h: number): void {
  if (w < 24 || h < 16) return;
  const s = g.s;
  const [base, dark, light] = ERA_PALETTES[era]!.front;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  ctx.fillStyle = 'rgba(12,4,12,0.55)';
  rr(ctx, x - 2.5, y - 2.5, w + 5, h + 5, 8 * s);
  ctx.fill();
  ctx.save();
  rr(ctx, x, y, w, h, 6 * s);
  ctx.clip();
  wood(ctx, x, y, w, h, {
    base: tone(base, 0.08), dark, light, seed: Math.round(600 + x + y), grain: era >= 4 ? 0.4 : 0.7,
  });
  ao(ctx, x, y + h - 14 * s, w, 14 * s, 'bottom', 0.35);
  ctx.restore();
  rr(ctx, x, y, w, h, 6 * s);
  ink(ctx, 2.4);
  ctx.fillStyle = rgba(light, 0.55);
  ctx.fillRect(x + 6, y + 2, w - 12, 1.5);
  rr(ctx, x + 7 * s, y + 7 * s, w - 14 * s, h - 14 * s, 5 * s);
  if (era >= 3) {
    ink(ctx, 3);
    ink(ctx, 1.4, t);
  } else {
    ink(ctx, 1.5, rgba(dark, 0.8));
  }
  const cx = x + w / 2;
  const cy = y + Math.min(h / 2, 27 * s);
  if (era === 2 || era === 4) {
    rr(ctx, cx - 16 * s, cy - 6 * s, 32 * s, 12 * s, 6 * s);
    paint(ctx, metal(ctx, cx - 16 * s, cx + 16 * s, t, hi), 2);
    rr(ctx, cx - 10 * s, cy, 20 * s, 3.4 * s, 2);
    ctx.fillStyle = 'rgba(40,20,5,0.6)';
    ctx.fill();
  } else if (era === 3) {
    stud(ctx, cx, cy - 5 * s, 4.6 * s, '#8a5d18', hi, 1.6);
    circle(ctx, cx, cy + 4 * s, 7.5 * s);
    ink(ctx, 4.4 * s);
    ink(ctx, 2.2 * s, '#e6b64c');
  } else if (era === 5) {
    at(ctx, cx, cy, s, 0, () => jewel(ctx, 9, '#8ae8ff'));
    for (const d of [-1, 1]) stud(ctx, cx + d * 16 * s, cy, 2.8 * s, '#a5701f', '#fff3bd', 1.2);
    sparkle(ctx, cx - 3 * s, cy - 4 * s, 3.4 * s, '#ffffff');
  } else {
    stud(ctx, cx, cy, 6.5 * s, era === 0 ? '#4a4541' : '#1f6b64', era === 0 ? '#bdb7af' : '#9fe0d2', 1.8);
  }
}

function apron(ctx: Ctx, g: Geo, era: number): void {
  const [base, dark, light] = ERA_PALETTES[era]!.front;
  const s = g.s;
  const top = g.frontY + g.lipH;
  wood(ctx, 0, top, g.W, g.H - top, { base, dark, light, seed: 700 + era, knots: era === 0 ? 2 : 0, grain: 0.5 });
  ao(ctx, 0, top, g.W, 20 * s, 'top', 0.65);
  // Plain wood behind the sweep meter (no frame: it must vanish cleanly under the re-cut dial).
  const y = g.bar ? g.bar.y + g.bar.h + 18 * s : top + 18 * s;
  const n = g.W > 560 ? 4 : 2;
  const margin = 12 * s;
  const gap = 9 * s;
  const dw = (g.W - margin * 2 - gap * (n - 1)) / n;
  const h = clamp(g.bottom - y - 8 * s, 34 * s, 66 * s);
  for (let row = 0, yy = y; yy < g.H && row < 4; row++, yy += h + gap) {
    for (let i = 0; i < n; i++) drawer(ctx, g, era, margin + i * (dw + gap), yy, dw, h);
  }
  ao(ctx, 0, g.bottom - 26 * s, g.W, 26 * s, 'bottom', 0.4);
}

export function paintBench(ctx: Ctx, g: Geo, era: number): void {
  benchTop(ctx, g, era);
  workMat(ctx, g, era);
  // Where the geode rests.
  shadow(ctx, g.cx + g.r * 0.1, g.gy + g.r * 0.92, g.r * 1.1, g.r * 0.22, 0.5);
  shadow(ctx, g.cx, g.gy + g.r * 0.88, g.r * 0.72, g.r * 0.1, 0.55);
  edgeProps(ctx, g, era);
  apron(ctx, g, era);
  lip(ctx, g, era);
}
