/** Era wall decor: shelf and hanging props (static layer). */
import { type Ctx, type Geo, crystal, gem, glow, ink, leaf, rr, paint, sparkle, stud } from './bgPaint';
import {
  at, balanceScale, book, clayMallet, cobweb, crystalCluster, framedGem, glassDome, jar, jewelBox, plank, plant,
  ropeCoil, tinCan, toolChisel, toolHammer, toolPliers, toolSaw, toolWrench,
} from './bgProps';

/** Positions shared by every era: shelf extents and the two quiet wall pockets beside the geode. */
function slots(g: Geo): { x0: number; x1: number; w: number; y: number; leftX: number; leftY: number; rightX: number; rightY: number } {
  const { x0, x1, y } = g.shelf;
  // Thumbnails have no room under the window, so the left pocket sits beside it instead.
  const thumb = g.bar === null;
  return {
    x0, x1, y, w: x1 - x0,
    leftX: thumb ? g.win.x + g.win.w + 30 * g.s : Math.max(24 * g.s, g.cx - g.r * 1.55),
    leftY: thumb ? g.backY - 40 * g.s
      : Math.min(g.backY - 62 * g.s, Math.max(g.win.y + g.win.h + 48 * g.s, g.gy - g.r * 0.35)),
    rightX: Math.min(g.W - 24 * g.s, g.cx + g.r * 1.6),
    rightY: Math.min(g.backY - 54 * g.s, g.gy - g.r * 0.2),
  };
}

function crateDecor(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const p = slots(g);
  at(ctx, 0, g.top - 4, s, 0, () => cobweb(ctx, 66));
  // A crooked plank hung from two ropes.
  for (const x of [p.x0 + 8 * s, p.x1 - 8 * s]) {
    ctx.beginPath();
    ctx.moveTo(x, g.top - 4);
    ctx.lineTo(x, p.y + 4 * s);
    ink(ctx, 4.5 * s);
    ink(ctx, 2.4 * s, '#9d7a48');
  }
  ctx.save();
  ctx.translate((p.x0 + p.x1) / 2, p.y);
  ctx.rotate(0.03);
  ctx.translate(-(p.x0 + p.x1) / 2, -p.y);
  at(ctx, p.x0 + p.w * 0.23, p.y, s, 0, () => jar(ctx, 27, 34));
  at(ctx, p.x0 + p.w * 0.53, p.y, s, -0.03, () => tinCan(ctx, 22, 27, '#b0503a'));
  at(ctx, p.x0 + p.w * 0.79, p.y, s, 0, () => {
    crystal(ctx, 4, -9, 8, 17, 0.3, '#9b8f86');
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(-11, -9);
    ctx.lineTo(-2, -15);
    ctx.lineTo(10, -11);
    ctx.lineTo(13, 0);
    ctx.closePath();
    paint(ctx, '#6d625c', 2);
  });
  plank(ctx, p.x0, p.x1, p.y, s, '#8a6240', '#33190c', '#c89b6c', '#4a3020');
  ctx.restore();
  at(ctx, p.leftX, p.leftY - 8 * s, s, -0.08, () => ropeCoil(ctx, 17));
  // A single forgotten chisel stuck in the wall.
  at(ctx, p.rightX, p.rightY, s * 0.9, -0.5, () => toolChisel(ctx, '#7a5232'));
}

function oakDecor(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const p = slots(g);
  at(ctx, p.x0 + p.w * 0.1, p.y, s, 0, () => {
    book(ctx, -6, 9, 36, '#a33c35');
    book(ctx, 4, 8, 31, '#3f7d68');
    book(ctx, 13, 10, 39, '#3e5f96');
  });
  at(ctx, p.x0 + p.w * 0.58, p.y, s, 0, () => plant(ctx, 18, 18, '#c8673f', 7));
  at(ctx, p.x0 + p.w * 0.84, p.y, s, 0.06, () => clayMallet(ctx));
  plank(ctx, p.x0, p.x1, p.y, s, '#c28242', '#673a18', '#f1bd78', '#7a4a22');
  // Tool rail with a few trusty tools.
  const railY = p.leftY - 30 * s;
  const rx0 = p.leftX - 26 * s;
  rr(ctx, rx0, railY, 56 * s, 9 * s, 3);
  paint(ctx, '#8f5529', 2.4);
  for (const x of [rx0 + 14 * s, rx0 + 42 * s]) stud(ctx, x, railY + 4.5 * s, 3 * s, '#68717f', '#e3edf5', 1.2);
  at(ctx, rx0 + 14 * s, railY + 32 * s, s * 0.82, 0.05, () => toolWrench(ctx));
  at(ctx, rx0 + 42 * s, railY + 34 * s, s * 0.82, -0.05, () => toolChisel(ctx, '#c24a35'));
  at(ctx, p.rightX, p.rightY, s * 0.9, 0.1, () => toolSaw(ctx, '#a8662f'));
}

function pegboardDecor(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const p = slots(g);
  const hook = (x: number, y: number): void => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 6 * s);
    ink(ctx, 4.5 * s);
    ink(ctx, 2.4 * s, '#e8eef4');
    stud(ctx, x, y, 3 * s, '#8a5d18', '#ffe39a', 1.2);
  };
  const xs = [0.1, 0.37, 0.64, 0.9].map((k) => p.x0 + p.w * k);
  const ty = p.y - 34 * s;
  for (const x of xs) hook(x, ty - 14 * s);
  at(ctx, xs[0]!, ty + 3 * s, s * 0.94, 0.06, () => toolHammer(ctx, '#c24a35'));
  at(ctx, xs[1]!, ty + 9 * s, s * 0.9, -0.04, () => toolSaw(ctx, '#c6913a'));
  at(ctx, xs[2]!, ty + 7 * s, s * 0.9, 0.04, () => toolWrench(ctx));
  at(ctx, xs[3]!, ty + 6 * s, s * 0.92, -0.05, () => toolPliers(ctx, '#2f7d8a'));
  // Brass rule hung on the board and tools on the left panel.
  at(ctx, p.leftX - 14 * s, p.leftY, s * 0.84, 0.08, () => toolChisel(ctx, '#2f7d8a'));
  at(ctx, p.leftX + 12 * s, p.leftY + 2 * s, s * 0.84, -0.06, () => toolChisel(ctx, '#c24a35'));
  at(ctx, p.rightX, p.rightY, s * 0.95, 0.12, () => toolHammer(ctx, '#a8662f'));
  at(ctx, p.rightX + 2 * s, p.rightY + 58 * s, s * 0.8, -0.3, () => toolWrench(ctx));
}

function velvetDecor(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const p = slots(g);
  at(ctx, p.x0 + p.w * 0.2, p.y, s, 0, () => glassDome(ctx, 30, 46, '#ff5fa8'));
  at(ctx, p.x0 + p.w * 0.53, p.y, s, 0, () => balanceScale(ctx));
  at(ctx, p.x0 + p.w * 0.83, p.y, s, 0, () => jewelBox(ctx, 30));
  plank(ctx, p.x0 - 3 * s, p.x1 + 3 * s, p.y, s, '#56201f', '#240b0d', '#9a4a3c', '#c99436');
  ctx.fillStyle = '#e6b64c';
  ctx.fillRect(p.x0, p.y + 6.5 * s, p.w, 2 * s);
  at(ctx, p.leftX, p.leftY, s, -0.03, () => framedGem(ctx, 42, 50, '#38d6c4'));
  at(ctx, p.rightX, p.rightY, s, 0.04, () => framedGem(ctx, 36, 44, '#c86bff'));
}

function conservatoryDecor(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const p = slots(g);
  at(ctx, p.x0 + p.w * 0.19, p.y, s, 0, () => plant(ctx, 22, 21, '#c8673f', 14, '#ff8fb0'));
  at(ctx, p.x0 + p.w * 0.52, p.y, s, 0, () => glassDome(ctx, 27, 41, '#58d68a'));
  at(ctx, p.x0 + p.w * 0.83, p.y, s, 0, () => plant(ctx, 20, 18, '#4f9fb0', 15));
  plank(ctx, p.x0, p.x1, p.y, s, '#f3e8cd', '#a58f68', '#ffffff', '#d6a94a');
  // Trailing vine under the shelf.
  ctx.beginPath();
  ctx.moveTo(p.x1 - 8 * s, p.y + 8 * s);
  ctx.bezierCurveTo(p.x1 + 6 * s, p.y + 28 * s, p.x1 - 16 * s, p.y + 44 * s, p.x1 - 2 * s, p.y + 70 * s);
  ink(ctx, 2.6, '#2f6e43');
  for (let i = 0; i < 9; i++) {
    const y = p.y + 14 * s + i * 6.2 * s;
    leaf(ctx, p.x1 - 3 * s + Math.sin(i * 1.3) * 5 * s, y, 12 * s, i % 2 ? 0.5 : 2.6, i % 3 ? '#4fa85a' : '#79c86a', 1.3);
  }
  // Potted plants standing on the sill wall.
  at(ctx, p.leftX, g.backY - 28 * s, s, 0, () => plant(ctx, 28, 27, '#c8673f', 16, '#ffcf4a'));
  at(ctx, p.rightX + 4 * s, g.backY - 28 * s, s, 0, () => plant(ctx, 32, 31, '#b85a38', 17));
}

function hallDecor(ctx: Ctx, g: Geo): void {
  const s = g.s;
  const p = slots(g);
  at(ctx, p.x0 + p.w * 0.19, p.y - 1, s, 0, () => crystalCluster(ctx, ['#5fd8ff', '#8a9bff', '#b9f4ff'], 34, '120,210,255'));
  at(ctx, p.x0 + p.w * 0.52, p.y - 1, s, 0, () => crystalCluster(ctx, ['#ff8fd0', '#c58bff', '#ffc2f4'], 47, '255,150,230'));
  at(ctx, p.x0 + p.w * 0.84, p.y - 1, s, 0, () => crystalCluster(ctx, ['#ffd45a', '#ffa24a', '#fff0a8'], 31, '255,200,110'));
  plank(ctx, p.x0 - 4 * s, p.x1 + 4 * s, p.y, s, '#e6b64c', '#8f611a', '#fff3bd', '#f0c25a');
  for (let i = 0; i < 4; i++) gem(ctx, p.x0 + p.w * (0.14 + i * 0.24), p.y + 5.5 * s, 4 * s, i % 2 ? '#c86bff' : '#4fb6ff', 1.1);
  // Wall sconces.
  for (const [x, y, c] of [[p.leftX, p.leftY - 24 * s, '#8ae8ff'], [p.rightX, p.rightY - 20 * s, '#d79bff']] as const) {
    glow(ctx, x, y - 14 * s, 44 * s, '170,180,255', 0.55);
    at(ctx, x, y, s, 0, () => {
      crystal(ctx, -9, 0, 7, 19, -0.42, c);
      crystal(ctx, 9, 0, 7, 19, 0.42, c);
      crystal(ctx, 0, -1, 10, 31, 0, c);
      ctx.beginPath();
      ctx.moveTo(-15, 0);
      ctx.quadraticCurveTo(0, 16, 15, 0);
      ctx.closePath();
      paint(ctx, '#f0c25a', 2.2);
      stud(ctx, 0, 11, 4, '#a5701f', '#fff3bd', 1.4);
    });
    sparkle(ctx, x + 2 * s, y - 27 * s, 6 * s, '#ffffff');
  }
}

export const DECOR = [crateDecor, oakDecor, pegboardDecor, velvetDecor, conservatoryDecor, hallDecor];
