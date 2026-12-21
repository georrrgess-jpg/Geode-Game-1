/** Bench surface in light perspective, its front, and the props on it (static layer). */
import { INK } from '../shared/theme';
import {
  type Ctx, type Geo, circle, clamp, crystal, gem, glow, hGrad, ink, leaf, oval, paint, poly, rgba, rng, rr, shadow,
  sparkle, stud, tone, vGrad, wood,
} from './bgPaint';
import { at, crystalCluster, loupe, oilCan, plant, ruler, sack, tassel, toolChisel, toolWrench } from './bgProps';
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
  const stone = era >= 4;
  if (stone) {
    ctx.fillStyle = vGrad(ctx, g.backY, g.frontY, [[0, tone(base, -0.2)], [0.55, base], [1, tone(base, 0.12)]]);
    ctx.fillRect(0, g.backY, g.W, depth);
    const rand = rng(300 + era);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, g.backY, g.W, depth);
    ctx.clip();
    for (let i = 0; i < 16; i++) {
      let x = rand() * g.W;
      let y = g.backY + rand() * depth;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += 8 + rand() * 24;
        y += (rand() - 0.5) * 18;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgba(rand() < 0.5 ? dark : light, 0.25 + rand() * 0.45);
      ctx.lineWidth = 0.5 + rand() * 1.8;
      ctx.stroke();
    }
    ctx.restore();
    // Slab joints.
    for (const bx of [g.cx - g.r * 1.55, g.cx + g.r * 1.55]) {
      ctx.beginPath();
      ctx.moveTo(bx, g.backY);
      ctx.lineTo(persp(g, bx, g.frontY), g.frontY);
      ink(ctx, 1.6, rgba(dark, 0.8));
    }
  } else {
    const cuts = [0, 0.24, 0.57, 1];
    for (let i = 0; i < 3; i++) {
      const y0 = g.backY + depth * cuts[i]!;
      const y1 = g.backY + depth * cuts[i + 1]!;
      const off = era === 0 ? [-0.12, 0.04, -0.03][i]! : [-0.05, 0.02, 0][i]!;
      wood(ctx, 0, y0, g.W, y1 - y0, {
        base: tone(base, off), dark, light, seed: 200 + era * 10 + i,
        knots: era === 0 ? 3 : 1, grain: era === 3 ? 0.7 : 1,
      });
      if (i > 0) {
        ctx.fillStyle = rgba(dark, era === 0 ? 0.95 : 0.65);
        ctx.fillRect(0, y0 - 1, g.W, era === 0 ? 3.4 * s : 1.6);
        ctx.fillStyle = rgba(light, 0.55);
        ctx.fillRect(0, y0 + (era === 0 ? 3.4 * s - 1 : 0.8), g.W, 1.2);
      }
      // End joint.
      const bx = [g.cx + g.r * 1.45, g.cx - g.r * 1.2, g.cx + g.r * 0.5][i]!;
      ctx.beginPath();
      ctx.moveTo(persp(g, bx, y0), y0);
      ctx.lineTo(persp(g, bx, y1), y1);
      ink(ctx, era === 0 ? 3 : 1.5, rgba(dark, 0.85));
      if (era === 0) {
        for (const d of [-7, 7]) {
          stud(ctx, persp(g, bx, (y0 + y1) / 2) + d * s, (y0 + y1) / 2, 2.4 * s, '#3f3a37', '#a09890', 1.1);
        }
      }
    }
  }
  // Shade at the back, sheen toward the key light.
  ctx.fillStyle = vGrad(ctx, g.backY, g.backY + depth * 0.5, [[0, 'rgba(20,8,18,0.5)'], [1, 'rgba(20,8,18,0)']]);
  ctx.fillRect(0, g.backY, g.W, depth * 0.5);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, g.backY, g.W, depth);
  ctx.clip();
  ctx.translate(g.cx - g.r * 0.55, g.benchY - g.r * 0.1);
  ctx.scale(1, 0.3);
  glow(ctx, 0, 0, g.r * 2.1, '255,238,195', stone ? 0.22 : 0.3);
  ctx.restore();
  ctx.fillStyle = 'rgba(30,27,46,0.95)';
  ctx.fillRect(0, g.backY - 1.5, g.W, 3);
  ctx.fillStyle = rgba(light, 0.6);
  ctx.fillRect(0, g.backY + 1.8, g.W, 1.4);
}

/** Crimson velvet pad with a teal border and gold trim (era 3). */
function velvetMat(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const y0 = g.benchY - g.r * 0.36;
  const y1 = g.frontY - 4 * s;
  const half = Math.min(g.W * 0.45, g.r * 1.52);
  const mat = (inset: number): void => {
    const k = inset * s;
    poly(ctx, [
      [g.cx - half * 0.9 + k, y0 + k * 0.55], [g.cx + half * 0.9 - k, y0 + k * 0.55],
      [g.cx + half - k, y1 - k * 0.55], [g.cx - half + k, y1 - k * 0.55],
    ]);
  };
  ctx.save();
  ctx.translate(3 * s, 4 * s);
  mat(0);
  ctx.fillStyle = 'rgba(12,2,8,0.45)';
  ctx.fill();
  ctx.restore();
  mat(0);
  paint(ctx, vGrad(ctx, y0, y1, [[0, '#0d5a58'], [1, '#17918a']]), 2.6);
  mat(5);
  ink(ctx, 2.4, '#f2ca66');
  mat(10);
  paint(ctx, vGrad(ctx, y0, y1, [[0, '#6e0f2b'], [0.55, '#a81f40'], [1, '#8a1634']]), 2);
  ctx.save();
  mat(10);
  ctx.clip();
  ctx.translate(g.cx - g.r * 0.4, (y0 + y1) / 2);
  ctx.scale(1, 0.3);
  glow(ctx, 0, 0, half, '255,120,150', 0.42);
  ctx.restore();
  mat(14);
  ctx.setLineDash([4 * s, 4 * s]);
  ink(ctx, 1.1, 'rgba(255,214,120,0.75)');
  ctx.setLineDash([]);
  for (const [x, y] of [[-0.9, 0], [0.9, 0], [1, 1], [-1, 1]] as const) {
    stud(ctx, g.cx + x * (half - 6 * s), y ? y1 - 3 * s : y0 + 3 * s, 4 * s, '#a5701f', '#fff0b4', 1.5);
  }
}

/** Small things resting on the bench, kept clear of the geode and the auto-chisel. */
function benchProps(ctx: Ctx, g: Geo, era: number): void {
  const s = g.s;
  const rx = Math.min(g.W - 30 * s, g.cx + g.r * 1.55);
  const ry = g.benchY + g.r * 0.02;
  const lx = Math.max(26 * s, g.cx - g.r * 1.58);
  const ly = g.frontY - 11 * s;
  const rand = rng(400 + era);
  const chips = (x: number, y: number, color: string, n: number): void => {
    for (let i = 0; i < n; i++) {
      const cx = x + (rand() - 0.5) * 48 * s;
      const cy = y + (rand() - 0.5) * 17 * s;
      const k = (2 + rand() * 4) * s;
      shadow(ctx, cx + 2, cy + k * 0.6, k * 1.4, k * 0.6, 0.3);
      poly(ctx, [[cx - k, cy + k * 0.6], [cx - k * 0.3, cy - k * 0.7], [cx + k, cy - k * 0.1], [cx + k * 0.5, cy + k * 0.7]]);
      paint(ctx, color, 1.5);
    }
  };
  if (era === 0) {
    chips(rx, ry + 6 * s, '#8d8078', 8);
    for (let i = 0; i < 3; i++) {
      at(ctx, rx - 14 * s + i * 13 * s, ry + 23 * s - i * 3 * s, s, rand() * 2 - 1, () => {
        ctx.beginPath();
        ctx.moveTo(-9, 0);
        ctx.lineTo(9, 0);
        ink(ctx, 4);
        ink(ctx, 2, '#b5aea6');
        oval(ctx, -9, 0, 2, 3.6);
        paint(ctx, '#8d867f', 1.2);
      });
    }
    chips(lx, ly, '#b98a55', 5);
  } else if (era === 1) {
    shadow(ctx, rx + 4 * s, ry + 8 * s, 34 * s, 9 * s);
    at(ctx, rx - 4 * s, ry - 4 * s, s * 0.82, -1.32, () => toolChisel(ctx, '#c24a35'));
    at(ctx, rx + 6 * s, ry + 17 * s, s * 0.78, 1.42, () => toolWrench(ctx));
    chips(lx, ly, '#d9a566', 5);
  } else if (era === 2) {
    shadow(ctx, rx + 5 * s, ry + 2 * s, 24 * s, 8 * s);
    at(ctx, rx + 2 * s, ry + 1 * s, s * 0.85, 0, () => oilCan(ctx));
    shadow(ctx, rx - 4 * s, ry + 22 * s, 34 * s, 6 * s);
    at(ctx, rx - 6 * s, ry + 20 * s, s, -0.09, () => ruler(ctx, 76, 12));
    chips(lx, ly, '#caa25a', 4);
  } else if (era === 3) {
    at(ctx, rx + 3 * s, ry + 1 * s, s * 0.95, 0.1, () => loupe(ctx));
    gem(ctx, lx + 1 * s, ly - 3 * s, 7 * s, '#38d6c4');
    gem(ctx, lx + 16 * s, ly + 3 * s, 5.5 * s, '#ffcf4a');
    gem(ctx, lx - 13 * s, ly + 3 * s, 5 * s, '#e05bd0');
    sparkle(ctx, lx + 4 * s, ly - 8 * s, 4 * s, '#ffffff');
  } else if (era === 4) {
    shadow(ctx, rx + 6 * s, ry + 8 * s, 26 * s, 8 * s);
    at(ctx, rx + 6 * s, ry + 6 * s, s, 0, () => plant(ctx, 25, 22, '#c8673f', 22, '#ffffff'));
    for (let i = 0; i < 7; i++) {
      leaf(ctx, lx + (rand() - 0.5) * 52 * s, ly + (rand() - 0.5) * 12 * s, (9 + rand() * 6) * s, rand() * 6.28,
        i % 2 ? '#79c86a' : '#ffb3c6', 1.2);
    }
  } else {
    shadow(ctx, rx + 6 * s, ry + 8 * s, 30 * s, 8 * s);
    at(ctx, rx + 6 * s, ry + 6 * s, s, 0, () => crystalCluster(ctx, ['#6fe4ff', '#c58bff', '#ff8fd0'], 38, '150,200,255'));
    gem(ctx, lx - 2 * s, ly - 3 * s, 7 * s, '#ff8fd0');
    gem(ctx, lx + 14 * s, ly + 3 * s, 5.5 * s, '#5fd8ff');
    gem(ctx, lx - 15 * s, ly + 2 * s, 5 * s, '#ffd45a');
    sparkle(ctx, lx + 2 * s, ly - 8 * s, 4 * s, '#ffffff');
  }
}

/** Front edge of the bench top. */
function lip(ctx: Ctx, g: Geo, era: number): void {
  const [base, dark, light] = ERA_PALETTES[era]!.bench;
  const s = g.s;
  const y = g.frontY;
  const h = g.lipH;
  if (era >= 4) {
    ctx.fillStyle = vGrad(ctx, y, y + h, [[0, light], [0.35, base], [1, dark]]);
    ctx.fillRect(0, y, g.W, h);
  } else {
    wood(ctx, 0, y, g.W, h, { base: tone(base, -0.08), dark, light, seed: 500 + era, knots: era === 0 ? 2 : 0 });
    ctx.fillStyle = vGrad(ctx, y, y + h, [[0, 'rgba(255,235,200,0.25)'], [0.5, 'rgba(255,235,200,0)'], [1, 'rgba(20,8,16,0.4)']]);
    ctx.fillRect(0, y, g.W, h);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(0, y - 1.2, g.W, 2.2);
  ctx.fillStyle = rgba(light, 0.95);
  ctx.fillRect(0, y + 1.2, g.W, 1.6);
  if (era === 0) {
    // Splintered, chipped front edge.
    const rand = rng(77);
    const room = g.bar ? clamp((g.bar.y - y - h - 2) / (15 * s), 0.25, 1) : 1;
    for (let x = 8; x < g.W; x += 24 + rand() * 46) {
      const w = (5 + rand() * 10) * s;
      poly(ctx, [[x, y + h], [x + w * 0.4, y + h - (3 + rand() * 6) * s], [x + w, y + h]]);
      paint(ctx, '#2b1810', 1.6);
      poly(ctx, [[x + w, y + h - 1], [x + w + 3 * s, y + h + (5 + rand() * 9) * s * room], [x + w + 7 * s, y + h - 1]]);
      paint(ctx, base, 1.6);
    }
  }
  if (era >= 3 || era === 2) {
    const [t, hi] = ERA_PALETTES[era]!.trim;
    const ty = y + h * 0.56;
    ctx.fillStyle = hGrad(ctx, 0, g.W, [[0, tone(t, -0.3)], [0.3, hi], [0.55, t], [0.85, hi], [1, tone(t, -0.3)]]);
    ctx.fillRect(0, ty, g.W, 3.4 * s);
  }
  ctx.fillStyle = INK;
  ctx.fillRect(0, y + h - 1.2, g.W, 2.6);
}

/** Calm routed panel that frames the timing bar. */
function barPanel(ctx: Ctx, g: Geo, era: number): number {
  const b = g.bar;
  const s = g.s;
  if (!b) return g.frontY + g.lipH + 10 * s;
  const [base] = ERA_PALETTES[era]!.front;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  const x = Math.max(6, b.x - 17 * s);
  const w = g.W - x * 2;
  const y = Math.max(g.frontY + g.lipH + 3, b.y - 13 * s);
  const h = b.y + b.h + 13 * s - y;
  rr(ctx, x, y, w, h, 13 * s);
  paint(ctx, vGrad(ctx, y, y + h, [[0, tone(base, -0.62)], [1, tone(base, -0.42)]]), 2.6);
  rr(ctx, x + 1.5, y + 2.5, w - 3, h - 2, 12 * s);
  ink(ctx, 1.4, 'rgba(255,230,190,0.16)');
  if (era >= 2) {
    rr(ctx, x - 2.6 * s, y - 2.6 * s, w + 5.2 * s, h + 5.2 * s, 15 * s);
    ink(ctx, 2.2 * s, t);
  }
  if (era >= 3) {
    for (const px of [x - 1, x + w + 1]) stud(ctx, px, y + h / 2, 4 * s, tone(t, -0.3), hi, 1.4);
  }
  return y + h;
}

function drawer(ctx: Ctx, g: Geo, era: number, x: number, y: number, w: number, h: number): void {
  if (w < 20 || h < 16) return;
  const s = g.s;
  const [base, dark, light] = ERA_PALETTES[era]!.front;
  const [t, hi] = ERA_PALETTES[era]!.trim;
  ctx.fillStyle = 'rgba(14,5,12,0.45)';
  rr(ctx, x - 2, y - 2, w + 4, h + 4, 8 * s);
  ctx.fill();
  wood(ctx, x, y, w, h, { base: tone(base, 0.06), dark, light, seed: Math.round(600 + x + y), knots: 0, grain: 0.8 });
  rr(ctx, x, y, w, h, 5 * s);
  ink(ctx, 2.6);
  ctx.fillStyle = rgba(light, 0.6);
  ctx.fillRect(x + 4, y + 2, w - 8, 1.6);
  if (era >= 3) {
    rr(ctx, x + 7 * s, y + 7 * s, w - 14 * s, h - 14 * s, 6 * s);
    ink(ctx, 3.2);
    ink(ctx, 1.6, t);
  } else {
    rr(ctx, x + 6 * s, y + 6 * s, w - 12 * s, h - 12 * s, 4 * s);
    ink(ctx, 1.6, rgba(dark, 0.75));
  }
  const cx = x + w / 2;
  const cy = y + Math.min(h / 2, 30 * s);
  if (era === 2) {
    rr(ctx, cx - 17 * s, cy - 6 * s, 34 * s, 12 * s, 6 * s);
    paint(ctx, vGrad(ctx, cy - 6 * s, cy + 6 * s, [[0, hi], [0.5, t], [1, '#7f551a']]), 2.2);
    rr(ctx, cx - 11 * s, cy - 1, 22 * s, 4 * s, 2);
    ctx.fillStyle = 'rgba(50,25,5,0.6)';
    ctx.fill();
  } else if (era === 5) {
    gem(ctx, cx, cy, 9 * s, '#8ae8ff', 2);
    for (const d of [-1, 1]) stud(ctx, cx + d * 16 * s, cy, 3 * s, '#a5701f', '#fff3bd', 1.3);
    sparkle(ctx, cx - 3 * s, cy - 5 * s, 3.5 * s, '#ffffff');
  } else {
    stud(ctx, cx, cy, 6.5 * s, tone(t, -0.35), hi, 2);
  }
}

function front(ctx: Ctx, g: Geo, era: number): void {
  const [base, dark, light] = ERA_PALETTES[era]!.front;
  const s = g.s;
  const top = g.frontY + g.lipH;
  wood(ctx, 0, top, g.W, g.H - top, { base, dark, light, seed: 700 + era, knots: era === 0 ? 4 : 1, grain: 0.6 });
  ctx.fillStyle = vGrad(ctx, top, top + 22 * s, [[0, 'rgba(14,5,14,0.6)'], [1, 'rgba(14,5,14,0)']]);
  ctx.fillRect(0, top, g.W, 22 * s);
  const below = barPanel(ctx, g, era);
  if (era === 0) {
    // Crate slats with gaps, nails and a diagonal brace.
    const slat = 44 * s;
    for (let y = below + 26 * s, i = 0; y < g.H; y += slat, i++) {
      ctx.fillStyle = '#140a08';
      ctx.fillRect(0, y, g.W, 6 * s);
      ctx.fillStyle = 'rgba(220,180,130,0.3)';
      ctx.fillRect(0, y + 6 * s, g.W, 1.6);
      for (const x of [18 * s, g.W - 18 * s]) stud(ctx, x, y + 20 * s, 3.2 * s, '#3f3a37', '#a09890', 1.3);
    }
    const y0 = below + 34 * s;
    const h = g.bottom - y0;
    if (h > 20) {
      ctx.save();
      poly(ctx, [[-4, g.bottom + 40], [g.W + 4, y0], [g.W + 4, y0 + 26 * s], [-4, g.bottom + 66]]);
      ctx.clip();
      wood(ctx, 0, y0, g.W, h + 70, { base: tone(base, 0.12), dark, light, seed: 733, knots: 2 });
      ctx.restore();
      poly(ctx, [[-4, g.bottom + 40], [g.W + 4, y0], [g.W + 4, y0 + 26 * s], [-4, g.bottom + 66]]);
      ink(ctx, 2.6);
      // "This way up" stencil arrows.
      for (const dx of [0, 24 * s]) {
        const ax = 34 * s + dx;
        const ay = y0 + 6 * s;
        poly(ctx, [
          [ax, ay], [ax + 9 * s, ay + 11 * s], [ax + 3.5 * s, ay + 11 * s], [ax + 3.5 * s, ay + 28 * s],
          [ax - 3.5 * s, ay + 28 * s], [ax - 3.5 * s, ay + 11 * s], [ax - 9 * s, ay + 11 * s],
        ]);
        ctx.fillStyle = 'rgba(20,10,8,0.55)';
        ctx.fill();
      }
    }
    at(ctx, g.W - 40 * s, g.bottom + 6 * s, s, 0.04, () => sack(ctx, 62, 62));
  } else if (era === 4) {
    // Sage cabinet doors with a fretwork vine and pots at the corners.
    const y = below + 30 * s;
    const dw = (g.W - 30 * s) / 2;
    drawer(ctx, g, era, 10 * s, y, dw, g.H - y - 14 * s);
    drawer(ctx, g, era, 20 * s + dw, y, dw, g.H - y - 14 * s);
    for (const [x, k] of [[24 * s, 1], [g.W - 24 * s, -1]] as const) {
      for (let i = 0; i < 9; i++) {
        leaf(ctx, x + k * (i % 3) * 9 * s, g.bottom - 4 * s - i * 6 * s, (18 - i) * s,
          -Math.PI / 2 + k * (0.9 - (i % 4) * 0.5), i % 2 ? '#3f9a54' : '#6cc15e', 1.5);
      }
    }
  } else {
    const y = below + (era === 0 ? 20 : 34) * s;
    const gap = 10 * s;
    const n = g.W > 440 ? 3 : 2;
    const dw = (g.W - gap * (n + 1)) / n;
    const h = Math.max(46 * s, Math.min(78 * s, g.bottom - y - 6 * s));
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < n; i++) drawer(ctx, g, era, gap + i * (dw + gap), y + row * (h + gap), dw, h);
    }
  }
  if (era === 1 && g.bar) {
    // Iron bench vise at the left corner.
    at(ctx, 17 * s, top + 2, s, 0, () => {
      rr(ctx, -16, -5, 34, 17, 4);
      paint(ctx, vGrad(ctx, -5, 12, [[0, '#8fa0b4'], [1, '#414b5c']]), 2.4);
      rr(ctx, -12, 12, 16, 10, 2);
      paint(ctx, '#4d586b', 2);
      ctx.beginPath();
      ctx.moveTo(-4, 17);
      ctx.lineTo(-4, 34);
      ink(ctx, 6);
      ink(ctx, 3, '#cfd9e6');
      stud(ctx, -4, 35, 3.6, '#68717f', '#e3edf5', 1.4);
      stud(ctx, 10, 3, 3, '#68717f', '#e3edf5', 1.2);
    });
  }
  if (era === 2) {
    for (const [x, k] of [[0, 1], [g.W, -1]] as const) {
      poly(ctx, [[x, top], [x + k * 26 * s, top], [x + k * 26 * s, top + 7 * s], [x + k * 7 * s, top + 7 * s],
        [x + k * 7 * s, top + 28 * s], [x, top + 28 * s]]);
      paint(ctx, '#d9a441', 2);
      stud(ctx, x + k * 4 * s, top + 4 * s, 2.4 * s, '#8a5d18', '#ffe39a', 1);
      stud(ctx, x + k * 19 * s, top + 4 * s, 2.4 * s, '#8a5d18', '#ffe39a', 1);
    }
  }
  if (era === 3) {
    // Velvet runners draped over the corners, with tassels.
    for (const [x, k] of [[0, 1], [g.W, -1]] as const) {
      poly(ctx, [[x - k * 4, g.frontY], [x + k * 30 * s, g.frontY], [x + k * 30 * s, top + 20 * s],
        [x + k * 15 * s, top + 33 * s], [x - k * 4, top + 22 * s]]);
      paint(ctx, hGrad(ctx, Math.min(x, x + k * 30 * s), Math.max(x, x + k * 30 * s),
        [[0, '#7d1130'], [0.5, '#b92a48'], [1, '#6b0c28']]), 2.4);
      ctx.beginPath();
      ctx.moveTo(x - k * 4, top + 18 * s);
      ctx.lineTo(x + k * 15 * s, top + 28 * s);
      ctx.lineTo(x + k * 30 * s, top + 15 * s);
      ink(ctx, 2.2, '#f2ca66');
      at(ctx, x + k * 15 * s, top + 33 * s, s, 0, () => tassel(ctx, 22));
    }
  }
  if (era === 5) {
    for (const x of [14 * s, g.W - 14 * s]) {
      const y0 = top + 4 * s;
      crystal(ctx, x, y0 + 30 * s, 9 * s, 26 * s, 0, '#8ae8ff');
      circle(ctx, x, y0 + 32 * s, 7 * s);
      paint(ctx, '#f0c25a', 2);
    }
  }
}

export function paintBench(ctx: Ctx, g: Geo, era: number): void {
  benchTop(ctx, g, era);
  if (era === 3) velvetMat(ctx, g);
  // Resting place of the geode.
  shadow(ctx, g.cx + g.r * 0.1, g.gy + g.r * 0.93, g.r * 1.05, g.r * 0.2, 0.42);
  benchProps(ctx, g, era);
  front(ctx, g, era);
  lip(ctx, g, era);
}
