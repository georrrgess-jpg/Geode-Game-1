/**
 * The GEODE CRACK logo: painted once into a canvas, then broken into shards that can
 * fly together, and swept by a band of light.
 */
import { displayFont, INK } from '../shared/theme';
import { AMBER, canvasOf, clamp, CYAN, easeOut, easeOutBack, hash, prism, TEAL, VIOLET, type Ctx } from './scene';

interface Shard {
  art: HTMLCanvasElement;
  x: number; // home position of the art's top-left, CSS px from the logo's top-left
  y: number;
  w: number;
  h: number;
  seed: number;
  delay: number; // 0..1
}

export interface Logo {
  w: number;
  h: number;
  art: HTMLCanvasElement;
  shards: Shard[];
  /** Draw whole, centred. `shine` 0..1 sweeps a band of light across it. */
  draw(ctx: Ctx, x: number, y: number, shine: number): void;
  /** Draw mid-assembly, k 0..1, shards flying in from around (fromX, fromY). */
  drawAssembling(ctx: Ctx, x: number, y: number, k: number, fromX: number, fromY: number): void;
}

interface Glyph {
  ch: string;
  x: number;
  y: number;
  rot: number;
}

/** Letters along a gentle arch. `arch` > 0 lifts the middle. */
function setWord(ctx: Ctx, word: string, cx: number, baseline: number, size: number, arch: number): Glyph[] {
  ctx.font = displayFont(size);
  const gap = size * 0.035;
  const widths = [...word].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (word.length - 1);
  let x = cx - total / 2;
  return [...word].map((ch, i) => {
    const mid = x + widths[i]! / 2;
    const t = (mid - cx) / (total / 2);
    x += widths[i]! + gap;
    return { ch, x: mid, y: baseline + t * t * arch - arch * 0.5, rot: t * (arch / total) * 1.6 };
  });
}

function eachGlyph(ctx: Ctx, glyphs: Glyph[], dy: number, fn: (ch: string) => void): void {
  for (const g of glyphs) {
    ctx.save();
    ctx.translate(g.x, g.y + dy);
    ctx.rotate(g.rot);
    fn(g.ch);
    ctx.restore();
  }
}

interface WordStyle {
  stops: [string, string, string, string];
  side: string;
  sideDeep: string;
  facetLight: string;
  facetDark: string;
  halo: string;
}

const GEODE_STYLE: WordStyle = {
  stops: ['#FFFFFF', '#BDF4FF', '#59C8F2', '#8A5CE6'],
  side: '#6B35B8',
  sideDeep: '#3A1A6E',
  facetLight: 'rgba(255,255,255,0.5)',
  facetDark: 'rgba(74,30,150,0.3)',
  halo: 'rgba(120,200,255,0.75)',
};

const CRACK_STYLE: WordStyle = {
  stops: ['#FFFBE0', '#FFE066', '#FFAE1F', '#F4661A'],
  side: '#C24A12',
  sideDeep: '#6E2208',
  facetLight: 'rgba(255,255,255,0.45)',
  facetDark: 'rgba(170,50,0,0.3)',
  halo: 'rgba(255,170,60,0.75)',
};

function paintWord(
  out: Ctx, dpr: number, W: number, glyphs: Glyph[], size: number, style: WordStyle,
  decorate?: (face: Ctx) => void,
): void {
  const depth = size * 0.11;
  const prep = (c: Ctx): void => {
    c.font = displayFont(size);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.lineJoin = 'round';
    c.miterLimit = 2;
  };
  prep(out);
  // Coloured halo and drop shadow.
  out.save();
  out.shadowColor = style.halo;
  out.shadowBlur = size * 0.3 * dpr;
  out.strokeStyle = INK;
  out.lineWidth = size * 0.21;
  eachGlyph(out, glyphs, depth, (ch) => out.strokeText(ch, 0, 0));
  out.restore();
  prep(out);
  out.strokeStyle = INK;
  out.lineWidth = size * 0.21;
  eachGlyph(out, glyphs, depth, (ch) => out.strokeText(ch, 0, 0));
  eachGlyph(out, glyphs, 0, (ch) => out.strokeText(ch, 0, 0));
  // Extruded sides.
  const steps = Math.max(4, Math.round(depth * 1.2));
  for (let i = steps; i >= 1; i--) {
    const f = i / steps;
    out.strokeStyle = out.fillStyle = f > 0.55 ? style.sideDeep : style.side;
    out.lineWidth = size * 0.09;
    eachGlyph(out, glyphs, depth * f, (ch) => {
      out.strokeText(ch, 0, 0);
      out.fillText(ch, 0, 0);
    });
  }
  // Cream rim and inner ink line.
  out.strokeStyle = '#FFF4DC';
  out.lineWidth = size * 0.1;
  eachGlyph(out, glyphs, 0, (ch) => out.strokeText(ch, 0, 0));
  out.strokeStyle = INK;
  out.lineWidth = size * 0.035;
  eachGlyph(out, glyphs, 0, (ch) => out.strokeText(ch, 0, 0));

  // The face, painted apart so the facets stay inside the letters.
  const faceCanvas = canvasOf(out.canvas.width, out.canvas.height);
  const face = faceCanvas.getContext('2d')!;
  face.setTransform(out.getTransform());
  prep(face);
  const top = Math.min(...glyphs.map((g) => g.y)) - size * 0.74;
  // Glyphs are filled in their own space (baseline at 0), so the gradient lives there too.
  const grad = face.createLinearGradient(0, -size * 0.72, 0, 0);
  style.stops.forEach((s, i) => grad.addColorStop([0, 0.24, 0.62, 1][i]!, s));
  face.fillStyle = grad;
  eachGlyph(face, glyphs, 0, (ch) => face.fillText(ch, 0, 0));
  face.globalCompositeOperation = 'source-atop';
  // Cut-gem facets.
  glyphs.forEach((g, i) => {
    const s = size * 0.5;
    const tri = (pts: number[], fill: string): void => {
      face.beginPath();
      face.moveTo(g.x + pts[0]! * s, g.y + pts[1]! * s);
      face.lineTo(g.x + pts[2]! * s, g.y + pts[3]! * s);
      face.lineTo(g.x + pts[4]! * s, g.y + pts[5]! * s);
      face.closePath();
      face.fillStyle = fill;
      face.fill();
    };
    const j = hash(i * 3 + size) - 0.5;
    tri([-0.9, -1.6, 0.3 + j, -0.75, -0.9, -0.2], style.facetLight);
    tri([0.9, -1.5, 0.3 + j, -0.75, 0.9, -0.3], style.facetDark);
    tri([-0.9, -0.2, 0.3 + j, -0.75, 0.2, 0.3], style.facetDark);
    tri([0.3 + j, -0.75, 0.9, -0.3, 0.9, 0.2], style.facetLight);
  });
  // Glossy upper half.
  face.fillStyle = 'rgba(255,255,255,0.3)';
  face.beginPath();
  face.ellipse(W / 2, top + size * 0.04, W * 0.55, size * 0.3, 0, 0, Math.PI * 2);
  face.fill();
  decorate?.(face);
  face.globalCompositeOperation = 'source-over';
  out.save();
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.drawImage(faceCanvas, 0, 0);
  out.restore();
}

/** A glowing jagged split, clipped to whatever is already painted. */
function crackLine(face: Ctx, x0: number, x1: number, y: number, size: number): void {
  const pts: Array<[number, number]> = [];
  const n = 11;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const zig = (i % 2 ? 1 : -1) * size * (0.05 + hash(i + 77) * 0.09);
    pts.push([x0 + (x1 - x0) * t, y + zig * (i === 0 || i === n ? 0.2 : 1) - (t - 0.5) * size * 0.16]);
  }
  const trace = (): void => {
    face.beginPath();
    pts.forEach(([x, py], i) => (i ? face.lineTo(x, py) : face.moveTo(x, py)));
  };
  face.lineJoin = 'miter';
  trace();
  face.strokeStyle = 'rgba(255,236,150,0.9)';
  face.lineWidth = size * 0.085;
  face.stroke();
  trace();
  face.strokeStyle = INK;
  face.lineWidth = size * 0.038;
  face.stroke();
  trace();
  face.strokeStyle = '#FFFFFF';
  face.lineWidth = size * 0.011;
  face.stroke();
}

function sliceShards(art: HTMLCanvasElement, w: number, h: number, dpr: number): Shard[] {
  const cols = 7;
  const rows = 5;
  const pt = (i: number, j: number): [number, number] => {
    const jx = i === 0 || i === cols ? 0 : (hash(i * 13 + j * 7) - 0.5) * 0.62;
    const jy = j === 0 || j === rows ? 0 : (hash(i * 5 + j * 17) - 0.5) * 0.62;
    return [((i + jx) / cols) * w, ((j + jy) / rows) * h];
  };
  const shards: Shard[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = pt(i, j);
      const b = pt(i + 1, j);
      const c = pt(i + 1, j + 1);
      const d = pt(i, j + 1);
      const tris = (i + j) % 2 ? [[a, b, d], [b, c, d]] : [[a, b, c], [a, c, d]];
      tris.forEach((tri, k) => {
        const cx = (tri[0]![0] + tri[1]![0] + tri[2]![0]) / 3;
        const cy = (tri[0]![1] + tri[1]![1] + tri[2]![1]) / 3;
        // Grow each triangle a hair so no seams show once assembled.
        const grown = tri.map(([x, y]) => {
          const len = Math.hypot(x - cx, y - cy) || 1;
          return [x + ((x - cx) / len) * 1.1, y + ((y - cy) / len) * 1.1] as [number, number];
        });
        const xs = grown.map((p) => p[0]);
        const ys = grown.map((p) => p[1]);
        const x = Math.max(0, Math.floor(Math.min(...xs)));
        const y = Math.max(0, Math.floor(Math.min(...ys)));
        const sw = Math.min(w, Math.ceil(Math.max(...xs))) - x;
        const sh = Math.min(h, Math.ceil(Math.max(...ys))) - y;
        if (sw < 2 || sh < 2) return;
        const piece = canvasOf(sw * dpr, sh * dpr);
        const p = piece.getContext('2d', { willReadFrequently: true })!;
        p.scale(dpr, dpr);
        p.translate(-x, -y);
        p.beginPath();
        grown.forEach(([gx, gy], n) => (n ? p.lineTo(gx, gy) : p.moveTo(gx, gy)));
        p.closePath();
        p.clip();
        p.drawImage(art, 0, 0, w, h);
        const data = p.getImageData(0, 0, piece.width, piece.height).data;
        let solid = false;
        for (let n = 3; n < data.length; n += 16) {
          if (data[n]! > 24) {
            solid = true;
            break;
          }
        }
        if (!solid) return;
        const seed = j * 100 + i * 2 + k;
        const fromMid = Math.hypot(cx / w - 0.5, cy / h - 0.5) / 0.7;
        shards.push({ art: piece, x, y, w: sw, h: sh, seed, delay: clamp(fromMid * 0.6 + hash(seed) * 0.4) });
      });
    }
  }
  return shards;
}

export function buildLogo(width: number, dpr: number): Logo {
  const W = Math.max(120, Math.round(width));
  const H = Math.round(W * 0.62);
  // Margin for the halo and crystals, so nothing is cut off at the canvas edge.
  const pad = Math.round(W * 0.1);
  const fullW = W + pad * 2;
  const fullH = H + pad * 2;
  const art = canvasOf(fullW * dpr, fullH * dpr);
  const ctx = art.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.translate(pad, pad);

  ctx.font = displayFont(100);
  const crackSize = Math.min((W * 0.86) / (ctx.measureText('CRACK').width / 100), H * 0.5);
  const geodeSize = crackSize * 0.86;
  const geodeBase = H * 0.445;
  const crackBase = geodeBase + crackSize * 0.83;

  // Crystal clusters framing the words.
  const s = crackSize * 0.5;
  const cluster = (x: number, y: number, dir: number, a: typeof CYAN, b: typeof CYAN): void => {
    prism(ctx, x, y, s * 0.3, s * 0.82, dir * 1.3, b, s * 0.05);
    prism(ctx, x, y, s * 0.3, s * 0.8, dir * 0.3, b, s * 0.05);
    prism(ctx, x, y, s * 0.42, s * 1.12, dir * 0.82, a, s * 0.05);
  };
  cluster(W * 0.17, geodeBase - geodeSize * 0.2, -1, CYAN, VIOLET);
  cluster(W * 0.83, geodeBase - geodeSize * 0.2, 1, VIOLET, CYAN);
  cluster(W * 0.12, crackBase - crackSize * 0.14, -1.25, AMBER, TEAL);
  cluster(W * 0.88, crackBase - crackSize * 0.14, 1.25, TEAL, AMBER);

  const geode = setWord(ctx, 'GEODE', W / 2, geodeBase, geodeSize, geodeSize * 0.14);
  paintWord(ctx, dpr, W, geode, geodeSize, GEODE_STYLE);
  const crack = setWord(ctx, 'CRACK', W / 2, crackBase, crackSize, crackSize * 0.07);
  paintWord(ctx, dpr, W, crack, crackSize, CRACK_STYLE, (face) =>
    crackLine(face, W * 0.04, W * 0.96, crackBase - crackSize * 0.31, crackSize),
  );

  const shards = sliceShards(art, fullW, fullH, dpr);
  const shineCanvas = canvasOf(fullW * dpr, fullH * dpr);
  const shineCtx = shineCanvas.getContext('2d')!;

  return {
    w: W,
    h: H,
    art,
    shards,
    draw(out, x, y, shine) {
      const left = x - fullW / 2;
      const top = y - fullH / 2;
      if (shine <= 0 || shine >= 1) {
        out.drawImage(art, left, top, fullW, fullH);
        return;
      }
      shineCtx.setTransform(1, 0, 0, 1, 0, 0);
      shineCtx.globalCompositeOperation = 'source-over';
      shineCtx.clearRect(0, 0, shineCanvas.width, shineCanvas.height);
      shineCtx.drawImage(art, 0, 0);
      shineCtx.globalCompositeOperation = 'source-atop';
      shineCtx.scale(dpr, dpr);
      const sx = -W * 0.45 + shine * fullW * 1.7;
      const g = shineCtx.createLinearGradient(sx - W * 0.16, 0, sx + W * 0.16, H * 0.22);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.82)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      shineCtx.fillStyle = g;
      shineCtx.fillRect(0, 0, fullW, fullH);
      out.drawImage(shineCanvas, left, top, fullW, fullH);
    },
    drawAssembling(out, x, y, k, fromX, fromY) {
      const left = x - fullW / 2;
      const top = y - fullH / 2;
      for (const sh of shards) {
        const t = clamp((k - sh.delay * 0.45) / 0.55);
        if (t <= 0) continue;
        const e = easeOutBack(t, 0.9);
        const a = hash(sh.seed + 3) * Math.PI * 2;
        const d = W * (0.12 + hash(sh.seed + 9) * 0.3);
        const hx = left + sh.x + sh.w / 2;
        const hy = top + sh.y + sh.h / 2;
        const sx = fromX + Math.cos(a) * d;
        const sy = fromY + Math.sin(a) * d * 0.8;
        const px = sx + (hx - sx) * e;
        const py = sy + (hy - sy) * e - Math.sin(easeOut(t) * Math.PI) * H * 0.16;
        out.save();
        out.translate(px, py);
        out.rotate((1 - easeOut(t)) * (hash(sh.seed + 5) - 0.5) * 8);
        const sc = 0.45 + 0.55 * easeOut(t);
        out.scale(sc, sc);
        out.globalAlpha *= clamp(t * 4);
        out.drawImage(sh.art, -sh.w / 2, -sh.h / 2, sh.w, sh.h);
        out.restore();
      }
    },
  };
}
